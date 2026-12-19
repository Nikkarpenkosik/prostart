<?php
declare(strict_types=1);
/* ПРОСТАРТ — HTTP API (порт handleApi из server.js). Все ответы — JSON, кроме ошибок статики. */

function admin_user_must_change(string $login): bool {
    foreach (load_users() as $u) {
        if (($u['login'] ?? '') === $login) return !empty($u['mustChange']);
    }
    return false;
}

function handle_api(): void {
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $route = route_path();
    $isWebhook = ($route === '/api/tg/webhook');
    if ($method !== 'GET' && $method !== 'HEAD' && !$isWebhook && !same_origin()) {
        throw new HttpError(403, 'Запрос с чужого сайта отклонён');
    }

    if ($route === '/api/public' && $method === 'GET') send(200, public_payload());

    /* --- Telegram webhook: секрет проверяется заголовком X-Telegram-Bot-Api-Secret-Token --- */
    if ($isWebhook && $method === 'POST') {
        if (TG_TOKEN === '' && TG_WEBHOOK_SECRET === '') throw new HttpError(404, 'Не найдено');
        $got = (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? '');
        if ($got === '' || !hash_equals(tg_webhook_secret(), $got)) throw new HttpError(403, 'Запрос отклонён');
        $update = read_json_body(MAX_JSON);
        try {
            tg_handle_update($update);
        } catch (Throwable $e) {
            error_log('[tg] webhook: ' . $e->getMessage());
        }
        send(200, ['ok' => true]);
    }

    if ($route === '/api/submissions' && $method === 'POST') {
        $ip = client_ip();
        if (rate_limited('sub:' . $ip, 5, 3600 * 1000)) throw new HttpError(429, 'Слишком много заявок. Попробуй позже.');
        $item = validate_submission(read_json_body(MAX_JSON));
        if ($item) {
            hit('sub:' . $ip, 3600 * 1000);
            update_db(function (array &$db) use ($item): void {
                array_unshift($db['submissions'], $item);
                if (count($db['submissions']) > 2000) $db['submissions'] = array_slice($db['submissions'], 0, 2000);
            });
            $type = $item['offerType'] === 'vacancy' ? 'вакансия' : 'программа/инициатива';
            $tgLine = !empty($item['telegram']) ? "\nTelegram организации: @{$item['telegram']}" : '';
            tg_notify_moderator("📥 Новая заявка на модерацию!\n\n{$item['title']}\n{$item['employer']} · {$item['city']}\nКатегория: {$item['catalogCategory']}\nТип: {$type}{$tgLine}\n\nОткрыть админку: " . TG_SITE_URL . '/admin/');
        }
        $replyLink = $item && !empty($item['replyToken'])
            ? 'https://t.me/' . TG_BOT_USERNAME . '?start=r_' . $item['replyToken']
            : '';
        send(201, ['ok' => true, 'replyLink' => $replyLink]);
    }

    /* Отклик подростка на вакансию организации: сохраняем и пересылаем в Telegram организации. */
    if ($route === '/api/responses' && $method === 'POST') {
        $ip = client_ip();
        if (rate_limited('resp:' . $ip, 3, 3600 * 1000)) throw new HttpError(429, 'Слишком много откликов. Попробуй позже.');
        $item = validate_response(read_json_body(MAX_JSON));
        if ($item) {
            $sub = null;
            $db = update_db(function (array &$db) use ($item, &$sub): void {
                foreach ($db['submissions'] as $s) {
                    if (is_array($s) && ($s['id'] ?? '') === $item['submissionId']) { $sub = $s; break; }
                }
                if (!$sub || ($sub['status'] ?? '') !== 'approved') throw new HttpError(404, 'Вакансия не найдена или снята с публикации');
                $db['responses'] = is_array($db['responses'] ?? null) ? $db['responses'] : [];
                array_unshift($db['responses'], $item);
                if (count($db['responses']) > 5000) $db['responses'] = array_slice($db['responses'], 0, 5000);
            });
            hit('resp:' . $ip, 3600 * 1000);
            $text = "📬 Новый отклик на «{$sub['title']}»\n{$sub['employer']} · {$sub['city']}\n\n👤 {$item['name']}\n💬 @{$item['telegram']}\n\n{$item['message']}\n\nНаписать: https://t.me/{$item['telegram']}";
            $vacancy = ['kind' => 'org', 'id' => 'sub-' . $sub['id'], 'title' => (string)($sub['title'] ?? ''), 'employer' => (string)($sub['employer'] ?? ''), 'city' => (string)($sub['city'] ?? '')];
            $d = tg_deliver_response($vacancy, $item, $sub, $text);
            send(201, ['ok' => true, 'delivered' => $d['delivered'], 'telegramDelivered' => $d['telegramDelivered'], 'emailSent' => $d['emailSent']]);
        }
        send(201, ['ok' => true, 'delivered' => false, 'telegramDelivered' => false, 'emailSent' => false]);
    }

    if ($route === '/api/ai/explain' && $method === 'POST') {
        send(200, explain_job(read_json_body(MAX_JSON)));
    }

    /* --- вход --- */
    if ($route === '/api/admin/login' && $method === 'POST') {
        $ip = client_ip();
        $b = read_json_body(MAX_JSON);
        $login = mb_strtolower(clean($b['login'] ?? null, 40), 'UTF-8');
        if (rate_limited('login:' . $ip, 8, 15 * 60 * 1000) || rate_limited('login:u:' . $login, 8, 15 * 60 * 1000)) {
            throw new HttpError(429, 'Слишком много попыток входа. Подожди 15 минут.');
        }
        $user = null;
        foreach (load_users() as $u) if (($u['login'] ?? '') === $login) { $user = $u; break; }
        $password = $b['password'] ?? '';
        $password = is_scalar($password) ? (string)$password : '';
        $ok = verify_password($password, $user ? (string)($user['hash'] ?? '') : DUMMY_HASH) && $user !== null;
        if (!$ok) {
            hit('login:' . $ip, 15 * 60 * 1000);
            hit('login:u:' . $login, 15 * 60 * 1000);
            error_log('[вход] неудачная попытка: ' . ($login !== '' ? $login : '(пусто)') . " с {$ip}");
            throw new HttpError(401, 'Неверный логин или пароль');
        }
        $sess = session_create((string)$user['login']);
        error_log('[вход] ' . $user['login']);
        send(200, ['login' => $user['login'], 'csrf' => $sess['csrf'], 'mustChange' => !empty($user['mustChange'])], [
            'Set-Cookie' => cookie_str($sess['token'], (int)(SESSION_MAX_MS / 1000)),
        ]);
    }

    /* --- всё ниже только для вошедших --- */
    if (str_starts_with($route, '/api/admin/')) {
        $session = session_get(session_token());

        if ($route === '/api/admin/me' && $method === 'GET') {
            if (!$session) throw new HttpError(401, 'Нужен вход');
            $mustChange = false;
            foreach (load_users() as $u) if (($u['login'] ?? '') === $session['login']) { $mustChange = !empty($u['mustChange']); break; }
            send(200, ['login' => $session['login'], 'csrf' => $session['csrf'], 'mustChange' => $mustChange]);
        }
        if (!$session) throw new HttpError(401, 'Нужен вход');
        if ($method !== 'GET' && (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $session['csrf']) {
            throw new HttpError(403, 'Сессия устарела, обнови страницу');
        }
        if ($route === '/api/admin/logout' && $method === 'POST') {
            session_delete($session['token']);
            send(200, ['ok' => true], ['Set-Cookie' => cookie_str('', 0)]);
        }

        if ($route === '/api/admin/password' && $method === 'POST') {
            $b = read_json_body(MAX_JSON);
            $current = $b['current'] ?? '';
            $current = is_scalar($current) ? (string)$current : '';
            $next = $b['next'] ?? null;
            if (rate_limited('pw:' . $session['login'], 5, 15 * 60 * 1000)) throw new HttpError(429, 'Слишком много попыток');
            with_lock('users', function () use ($session, $current, $next): void {
                $users = load_users();
                $idx = null;
                foreach ($users as $k => $u) if (($u['login'] ?? '') === $session['login']) { $idx = $k; break; }
                $u = $idx !== null ? $users[$idx] : null;
                if (!$u || !verify_password($current, (string)($u['hash'] ?? ''))) {
                    hit('pw:' . $session['login'], 15 * 60 * 1000);
                    throw new HttpError(400, 'Текущий пароль неверен');
                }
                $problem = password_problem($next);
                if ($problem !== '') throw new HttpError(400, $problem);
                if ($next === $current) throw new HttpError(400, 'Новый пароль должен отличаться от текущего');
                $users[$idx]['hash'] = hash_password((string)$next);
                $users[$idx]['mustChange'] = false;
                save_users($users);
                session_delete_others($session['login'], $session['token']);
            });
            @unlink(INITIAL_PASSWORD_FILE);
            send(200, ['ok' => true]);
        }

        if (admin_user_must_change($session['login'])) throw new HttpError(403, 'Сначала смени пароль', 'must_change');

        if ($route === '/api/admin/state' && $method === 'GET') {
            $db = load_db();
            send(200, [
                'gallery' => $db['gallery'],
                'volunteers' => $db['volunteers'],
                'volunteerCampaigns' => $db['volunteerCampaigns'],
                'documents' => $db['documents'],
                'explanations' => $db['explanations'],
                'aiEnabled' => AI_KEY !== '',
                'submissions' => $db['submissions'],
                'responses' => $db['responses'] ?? [],
                'categories' => CATEGORIES,
                'botUsername' => TG_BOT_USERNAME,
                'tgEnabled' => TG_TOKEN !== '',
            ]);
        }
        if ($route === '/api/admin/upload' && $method === 'POST') {
            $b = read_json_body(MAX_UPLOAD_JSON);
            send(201, ['url' => save_image($b['dataUrl'] ?? '')]);
        }
        if ($route === '/api/admin/upload-doc' && $method === 'POST') {
            $b = read_json_body(MAX_PDF_JSON);
            send(201, ['url' => save_pdf($b['dataUrl'] ?? '')]);
        }

        /* --- документы --- */
        if ($route === '/api/admin/documents' && $method === 'POST') {
            $item = validate_doc(read_json_body(MAX_JSON), null);
            update_db(function (array &$db) use ($item): void { $db['documents'][] = $item; });
            send(201, $item);
        }
        if (preg_match('#^/api/admin/documents/([a-z0-9]+)$#', $route, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $body = read_json_body(MAX_JSON);
                $old = null;
                $db = update_db(function (array &$db) use ($id, $body, &$old): void {
                    $i = find_index($db['documents'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['documents'][$i];
                    $db['documents'][$i] = validate_doc($body, $old);
                });
                drop_unused($db, [$old['file'] ?? '', $old['preview'] ?? '']);
                $i = find_index($db['documents'], $id);
                send(200, $db['documents'][$i]);
            }
            if ($method === 'DELETE') {
                $old = null;
                $db = update_db(function (array &$db) use ($id, &$old): void {
                    $i = find_index($db['documents'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['documents'][$i];
                    array_splice($db['documents'], $i, 1);
                });
                drop_unused($db, [$old['file'] ?? '', $old['preview'] ?? '']);
                send(200, ['ok' => true]);
            }
        }
        if (preg_match('#^/api/admin/documents/([a-z0-9]+)/move$#', $route, $m) && $method === 'POST') {
            $dir = read_json_body(MAX_JSON)['dir'] ?? null;
            update_db(function (array &$db) use ($m, $dir): void { move_item($db['documents'], $m[1], $dir); });
            send(200, ['ok' => true]);
        }

        /* --- пояснения ИИ --- */
        if ($route === '/api/admin/explanations' && $method === 'POST') {
            $b = read_json_body(MAX_JSON);
            $title = clean($b['title'] ?? null, 100, ['required' => true, 'label' => 'Название работы']);
            $text = clean($b['text'] ?? null, 1200, ['required' => true, 'label' => 'Пояснение', 'multiline' => true]);
            if (mb_strlen($text, 'UTF-8') < 20) throw new HttpError(400, 'Пояснение слишком короткое');
            $key = ai_key($title);
            if ($key === '') throw new HttpError(400, 'Название должно содержать буквы');
            $item = ['id' => new_id(), 'key' => $key, 'title' => $title, 'text' => $text, 'source' => 'manual', 'createdAt' => iso_now(), 'editedBy' => $session['login']];
            update_db(function (array &$db) use ($item, $key): void {
                foreach ($db['explanations'] as $x) {
                    if (is_array($x) && ($x['key'] ?? '') === $key) throw new HttpError(400, 'Пояснение для этой работы уже есть — измени его в списке');
                }
                array_unshift($db['explanations'], $item);
            });
            send(201, $item);
        }
        if (preg_match('#^/api/admin/explanations/([a-z0-9]+)$#', $route, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $body = read_json_body(MAX_JSON);
                $text = clean($body['text'] ?? null, 1200, ['required' => true, 'label' => 'Пояснение', 'multiline' => true]);
                if (mb_strlen($text, 'UTF-8') < 20) throw new HttpError(400, 'Пояснение слишком короткое');
                $updated = null;
                update_db(function (array &$db) use ($id, $text, $session, &$updated): void {
                    $i = find_index($db['explanations'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $db['explanations'][$i]['text'] = $text;
                    $db['explanations'][$i]['source'] = 'manual';
                    $db['explanations'][$i]['editedBy'] = $session['login'];
                    $updated = $db['explanations'][$i];
                });
                send(200, $updated);
            }
            if ($method === 'DELETE') {
                update_db(function (array &$db) use ($id): void {
                    $i = find_index($db['explanations'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    array_splice($db['explanations'], $i, 1);
                });
                send(200, ['ok' => true]);
            }
        }

        /* --- галерея --- */
        if ($route === '/api/admin/gallery' && $method === 'POST') {
            $item = validate_gallery(read_json_body(MAX_JSON), null);
            update_db(function (array &$db) use ($item): void { $db['gallery'][] = $item; });
            tg_broadcast("📸 Новое фото в галерее студотрядов!\n\n{$item['kind']} {$item['name']}\n{$item['school']} · {$item['city']}\n\nСмотреть: " . TG_SITE_URL . '/#activity');
            send(201, $item);
        }
        if (preg_match('#^/api/admin/gallery/([a-z0-9]+)$#', $route, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $body = read_json_body(MAX_JSON);
                $old = null;
                $db = update_db(function (array &$db) use ($id, $body, &$old): void {
                    $i = find_index($db['gallery'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['gallery'][$i];
                    $db['gallery'][$i] = validate_gallery($body, $old);
                });
                drop_unused($db, [$old['image'] ?? '']);
                $i = find_index($db['gallery'], $id);
                send(200, $db['gallery'][$i]);
            }
            if ($method === 'DELETE') {
                $old = null;
                $db = update_db(function (array &$db) use ($id, &$old): void {
                    $i = find_index($db['gallery'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['gallery'][$i];
                    array_splice($db['gallery'], $i, 1);
                });
                drop_unused($db, [$old['image'] ?? '']);
                send(200, ['ok' => true]);
            }
        }
        if (preg_match('#^/api/admin/gallery/([a-z0-9]+)/move$#', $route, $m) && $method === 'POST') {
            $dir = read_json_body(MAX_JSON)['dir'] ?? null;
            update_db(function (array &$db) use ($m, $dir): void { move_item($db['gallery'], $m[1], $dir); });
            send(200, ['ok' => true]);
        }

        /* --- волонтёрские отряды --- */
        if ($route === '/api/admin/volunteers' && $method === 'POST') {
            $item = validate_squad(read_json_body(MAX_JSON), null);
            update_db(function (array &$db) use ($item): void { $db['volunteers'][] = $item; });
            tg_broadcast("🤝 Новый волонтёрский отряд на сайте!\n\n{$item['title']}\n{$item['school']} · {$item['city']}\n\nСмотреть: " . TG_SITE_URL . '/#volunteer');
            send(201, $item);
        }
        if (preg_match('#^/api/admin/volunteers/([a-z0-9]+)$#', $route, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $body = read_json_body(MAX_JSON);
                $old = null;
                $db = update_db(function (array &$db) use ($id, $body, &$old): void {
                    $i = find_index($db['volunteers'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['volunteers'][$i];
                    $db['volunteers'][$i] = validate_squad($body, $old);
                });
                drop_unused($db, array_values((array)($old['photos'] ?? [])));
                $i = find_index($db['volunteers'], $id);
                send(200, $db['volunteers'][$i]);
            }
            if ($method === 'DELETE') {
                $old = null;
                $db = update_db(function (array &$db) use ($id, &$old): void {
                    $i = find_index($db['volunteers'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['volunteers'][$i];
                    array_splice($db['volunteers'], $i, 1);
                });
                drop_unused($db, array_values((array)($old['photos'] ?? [])));
                send(200, ['ok' => true]);
            }
        }
        if (preg_match('#^/api/admin/volunteers/([a-z0-9]+)/move$#', $route, $m) && $method === 'POST') {
            $dir = read_json_body(MAX_JSON)['dir'] ?? null;
            update_db(function (array &$db) use ($m, $dir): void { move_item($db['volunteers'], $m[1], $dir); });
            send(200, ['ok' => true]);
        }

        /* --- наборы волонтёров --- */
        if ($route === '/api/admin/volunteer-campaigns' && $method === 'POST') {
            $item = validate_campaign(read_json_body(MAX_JSON), null);
            update_db(function (array &$db) use ($item): void { $db['volunteerCampaigns'][] = $item; });
            tg_broadcast("📣 Новый набор волонтёров!\n\n{$item['title']}\n{$item['organization']} · {$item['city']}\n\nПодробнее: " . TG_SITE_URL . '/#volunteer-campaigns');
            send(201, $item);
        }
        if (preg_match('#^/api/admin/volunteer-campaigns/([a-z0-9]+)$#', $route, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $body = read_json_body(MAX_JSON);
                $old = null;
                $db = update_db(function (array &$db) use ($id, $body, &$old): void {
                    $i = find_index($db['volunteerCampaigns'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['volunteerCampaigns'][$i];
                    $db['volunteerCampaigns'][$i] = validate_campaign($body, $old);
                });
                drop_unused($db, [$old['image'] ?? '']);
                $i = find_index($db['volunteerCampaigns'], $id);
                send(200, $db['volunteerCampaigns'][$i]);
            }
            if ($method === 'DELETE') {
                $old = null;
                $db = update_db(function (array &$db) use ($id, &$old): void {
                    $i = find_index($db['volunteerCampaigns'], $id);
                    if ($i < 0) throw new HttpError(404, 'Не найдено');
                    $old = $db['volunteerCampaigns'][$i];
                    array_splice($db['volunteerCampaigns'], $i, 1);
                });
                drop_unused($db, [$old['image'] ?? '']);
                send(200, ['ok' => true]);
            }
        }

        /* --- заявки на модерацию --- */
        if (preg_match('#^/api/admin/submissions/([a-z0-9]+)$#', $route, $m) && $method === 'DELETE') {
            $id = $m[1];
            update_db(function (array &$db) use ($id): void {
                $i = find_index($db['submissions'], $id);
                if ($i < 0) throw new HttpError(404, 'Не найдено');
                array_splice($db['submissions'], $i, 1);
                $db['responses'] = array_values(array_filter((array)($db['responses'] ?? []), fn($r) => !is_array($r) || ($r['submissionId'] ?? '') !== $id));
            });
            send(200, ['ok' => true]);
        }
        if (preg_match('#^/api/admin/submissions/([a-z0-9]+)/contact$#', $route, $m) && $method === 'POST') {
            $b = read_json_body(MAX_JSON);
            $email = clean($b['email'] ?? null, 120, ['label' => 'Email организации']);
            if ($email !== '' && !valid_email($email)) throw new HttpError(400, 'Email организации: некорректный адрес');
            update_db(function (array &$db) use ($m, $email): void {
                $i = find_index($db['submissions'], $m[1]);
                if ($i < 0) throw new HttpError(404, 'Не найдено');
                $db['submissions'][$i]['email'] = $email;
            });
            send(200, ['ok' => true, 'email' => $email]);
        }
        if (preg_match('#^/api/admin/submissions/([a-z0-9]+)/decision$#', $route, $m) && $method === 'POST') {
            $b = read_json_body(MAX_JSON);
            $status = $b['status'] ?? null;
            if (!in_array($status, ['approved', 'rejected', 'pending'], true)) throw new HttpError(400, 'Некорректный статус');
            $checked = ($b['checked'] ?? null) === true;
            $sub = null;
            $wasApproved = false;
            $db = update_db(function (array &$db) use ($m, $b, $status, $checked, $session, &$sub, &$wasApproved): void {
                $i = find_index($db['submissions'], $m[1]);
                if ($i < 0) throw new HttpError(404, 'Не найдено');
                $current = $db['submissions'][$i];
                if ($status === 'approved' && ($current['offerType'] ?? '') === 'vacancy' && !$checked) {
                    throw new HttpError(400, 'Подтверди, что сверил вакансию с записью в банке вакансий ГСЗ');
                }
                $wasApproved = ($current['status'] ?? '') === 'approved';
                $current['status'] = $status;
                $current['note'] = clean($b['note'] ?? null, 300, ['label' => 'Комментарий']);
                $current['reviewedBy'] = $session['login'];
                $current['reviewedAt'] = iso_now();
                $current['checked'] = $status === 'approved' ? $checked : false;
                if (empty($current['replyToken'])) $current['replyToken'] = bin2hex(random_bytes(8));
                $db['submissions'][$i] = $current;
                $sub = $current;
            });
            if ($status === 'approved') {
                $link = 'https://t.me/' . TG_BOT_USERNAME . '?start=r_' . ($sub['replyToken'] ?? '');
                $tgLine = !empty($sub['telegram']) ? "\nTelegram организации: @{$sub['telegram']}" : '';
                tg_notify_moderator("✅ Заявка «{$sub['title']}» опубликована ({$session['login']}).{$tgLine}\nСсылка для подключения откликов: {$link}");
                if (!$wasApproved) {
                    tg_broadcast("🆕 Новое на ПРОСТАРТ!\n\n{$sub['title']}\n{$sub['employer']} · {$sub['city']}\nКатегория: {$sub['catalogCategory']}\n{$sub['pay']}\n\nПодробнее: " . TG_SITE_URL . '/#home');
                }
            } else {
                tg_notify_moderator("ℹ️ Заявка «{$sub['title']}»: статус {$status} ({$session['login']}).");
            }
            send(200, $sub);
        }
    }

    throw new HttpError(404, 'Не найдено');
}
