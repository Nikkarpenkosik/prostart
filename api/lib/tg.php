<?php
declare(strict_types=1);
/* ПРОСТАРТ — Telegram-бот @prostartbrsmbot (PHP-версия tg-bot.js).
   На хостинге работает через webhook: POST /api/tg/webhook с секретным заголовком Telegram
   (настраивается скриптом api/cli/tg-setup.php). Для локального запуска есть long polling: api/cli/tg-poll.php.
   - Модератор (username из TG_MODERATOR_USERNAME): уведомления о новых заявках, решениях и откликах на внешние вакансии.
   - Организации: /start r_<токен> — подключение чата к заявке, /responses — отклики по ней.
   - Пользователи: /start — подписка на новости, /latest — последние вакансии, /stop — отписка.
   - Отклики в боте: /start v_<id> — пошаговый отклик (имя → @username → сообщение → «да»),
     /cancel — отмена. Черновик хранится в tg-bot.json → drafts. */

function tg_load_state(): array {
    $s = read_json_file(TG_STATE_FILE, []);
    if (!is_array($s)) $s = [];
    $subs = [];
    foreach ((array)($s['subscribers'] ?? []) as $sub) if (is_array($sub)) $subs[] = $sub;
    $drafts = [];
    foreach ((array)($s['drafts'] ?? []) as $k => $d) if (is_array($d)) $drafts[(string)$k] = $d;
    return ['moderatorChatId' => $s['moderatorChatId'] ?? null, 'subscribers' => $subs, 'drafts' => $drafts];
}

function tg_save_state(array $state): void {
    write_json_file(TG_STATE_FILE, [
        'moderatorChatId' => $state['moderatorChatId'] ?? null,
        'subscribers' => array_values((array)($state['subscribers'] ?? [])),
        'drafts' => (object)(array)($state['drafts'] ?? []),
    ]);
}

/* Секрет webhook: TG_WEBHOOK_SECRET из .env, иначе детерминированно выводится из TG_TOKEN. */
function tg_webhook_secret(): string {
    if (TG_WEBHOOK_SECRET !== '') return TG_WEBHOOK_SECRET;
    return substr(hash('sha256', 'prostart-webhook|' . TG_TOKEN), 0, 32);
}

function tg_call(string $method, array $payload = []): array {
    if (TG_TOKEN === '') throw new RuntimeException('TG_TOKEN не задан');
    if (!function_exists('curl_init')) throw new RuntimeException('расширение curl не включено');
    $ch = curl_init('https://api.telegram.org/bot' . TG_TOKEN . '/' . $method);
    $body = json_encode($payload === [] ? new stdClass() : $payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 35,
        CURLOPT_CONNECTTIMEOUT => 10,
    ]);
    $data = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);
    if ($data === false) throw new RuntimeException('Telegram: ' . $err);
    $r = json_decode((string)$data, true);
    if (!is_array($r)) throw new RuntimeException('Telegram: некорректный ответ');
    return $r;
}

function tg_send($chatId, string $text) {
    if (!$chatId || TG_TOKEN === '' || !function_exists('curl_init')) return null;
    try {
        $r = tg_call('sendMessage', [
            'chat_id' => is_numeric($chatId) ? (int)$chatId : $chatId,
            'text' => mb_substr($text, 0, 4000, 'UTF-8'),
            'disable_web_page_preview' => true,
        ]);
        if (empty($r['ok'])) error_log('[tg] sendMessage: ' . ($r['description'] ?? 'ошибка'));
        return $r;
    } catch (Throwable $e) {
        error_log('[tg] sendMessage ошибка: ' . $e->getMessage());
        return null;
    }
}

function tg_notify_moderator(string $text): void {
    if (TG_TOKEN === '') return;
    $state = tg_load_state();
    if (!empty($state['moderatorChatId'])) tg_send($state['moderatorChatId'], $text);
}

/* Подписчик больше не получает сообщения: заблокировал бота, удалил чат или аккаунт. */
function tg_chat_gone($response): bool {
    if (!is_array($response)) return false;
    $code = (int)($response['error_code'] ?? 0);
    if ($code === 403 || $code === 404) return true;
    $description = strtolower((string)($response['description'] ?? ''));
    if ($code === 400) {
        foreach (['chat not found', 'user is deactivated', 'peer_id_invalid', 'bot was blocked by the user'] as $needle) {
            if (str_contains($description, $needle)) return true;
        }
    }
    return false;
}

function tg_broadcast(string $text): void {
    if (TG_TOKEN === '') return;
    $state = tg_load_state();
    foreach ($state['subscribers'] as $sub) {
        $chatId = $sub['chatId'] ?? null;
        if (!$chatId) continue;
        $r = tg_send($chatId, $text);
        if (tg_chat_gone($r)) {
            /* чат недоступен — убираем из подписчиков, чтобы не копить ошибки рассылки */
            with_lock('tg-bot', function () use ($chatId): void {
                $st = tg_load_state();
                $st['subscribers'] = array_values(array_filter($st['subscribers'], fn($x) => (string)($x['chatId'] ?? '') !== (string)$chatId));
                tg_save_state($st);
            });
        }
        usleep(120000); // бережём лимиты Telegram
    }
}

function tg_is_moderator(array $from): bool {
    $username = strtolower((string)($from['username'] ?? ''));
    return TG_MODERATOR_USERNAME !== '' && $username === TG_MODERATOR_USERNAME;
}

/* ---------- отклики через бота: вакансия, черновик, сохранение ---------- */

function tg_set_draft($chatId, ?array $draft): void {
    with_lock('tg-bot', function () use ($chatId, $draft): void {
        $st = tg_load_state();
        $k = (string)$chatId;
        if ($draft === null) unset($st['drafts'][$k]);
        else $st['drafts'][$k] = $draft;
        tg_save_state($st);
    });
}

/* Внешние вакансии из data/vacancies.js (порт загрузки фида с сайта). */
function tg_feed_items(): array {
    $file = ROOT . '/data/vacancies.js';
    if (!is_file($file)) return [];
    $raw = @file_get_contents($file);
    if (!is_string($raw)) return [];
    $a = strpos($raw, '{');
    $b = strrpos($raw, '}');
    if ($a === false || $b === false || $b <= $a) return [];
    $data = json_decode(substr($raw, $a, $b - $a + 1), true);
    return is_array($data) && is_array($data['items'] ?? null) ? $data['items'] : [];
}

/* Найти вакансию для deep-link «?start=v_<id>»: одобренную заявку организации (sub-…) или запись внешнего фида. */
function tg_resolve_vacancy(string $id): ?array {
    $id = trim($id);
    if ($id === '' || !preg_match('/^[A-Za-z0-9_-]{1,46}$/', $id)) return null;
    if (preg_match('/^sub-([a-z0-9]+)$/', $id, $m)) {
        $db = load_db();
        foreach ($db['submissions'] as $s) {
            if (!is_array($s) || ($s['id'] ?? '') !== $m[1]) continue;
            if (($s['status'] ?? '') !== 'approved') return null;
            return [
                'kind' => 'org',
                'id' => 'sub-' . $m[1],
                'submissionId' => $m[1],
                'title' => (string)($s['title'] ?? ''),
                'employer' => (string)($s['employer'] ?? ''),
                'city' => (string)($s['city'] ?? ''),
                'email' => (string)($s['email'] ?? ''),
                'hasChat' => !empty($s['chatId']),
                'sourceName' => 'Заявка организации',
                'sourceUrl' => '',
                'gszUrl' => (string)($s['gszUrl'] ?? ''),
            ];
        }
        return null;
    }
    foreach (tg_feed_items() as $v) {
        if (!is_array($v) || (string)($v['id'] ?? '') !== $id) continue;
        $status = (string)($v['status'] ?? 'open');
        if ($status !== '' && $status !== 'open') return null;
        $valid = (string)($v['validUntil'] ?? '');
        if ($valid !== '') {
            $t = strtotime($valid);
            if ($t !== false && $t < time()) return null;
        }
        return [
            'kind' => 'external',
            'id' => $id,
            'submissionId' => '',
            'title' => (string)($v['title'] ?? ''),
            'employer' => (string)($v['employer'] ?? ''),
            'city' => (string)($v['city'] ?? ''),
            'contactEmail' => (string)($v['contactEmail'] ?? ''),
            'sourceName' => (string)($v['sourceName'] ?? ''),
            'sourceUrl' => (string)($v['sourceUrl'] ?? ''),
            'gszUrl' => (string)($v['gszUrl'] ?? ''),
        ];
    }
    return null;
}

/* Куда уйдёт отклик — человекочитаемое пояснение для шагов бота. */
function tg_delivery_note(array $vacancy): string {
    if (($vacancy['kind'] ?? '') === 'org') {
        $email = trim((string)($vacancy['email'] ?? ''));
        $hasChat = !empty($vacancy['hasChat']);
        $who = (string)($vacancy['employer'] ?? '');
        if ($email !== '' && $hasChat) return "Отклик уйдёт организации «{$who}» на email {$email} и в Telegram.";
        if ($email !== '') return "Отклик уйдёт на email организации: {$email}.";
        if ($hasChat) return "Отклик уйдёт в Telegram организации «{$who}».";
        return 'Организация пока не указала email и не подключила Telegram — отклик сохранится, его передаст куратор ПРОСТАРТ.';
    }
    $src = (string)($vacancy['sourceName'] ?? '') !== '' ? (string)$vacancy['sourceName'] : 'источника';
    $ce = trim((string)($vacancy['contactEmail'] ?? ''));
    if ($ce !== '') return "Вакансия внешняя (сайт {$src}). Отклик уйдёт работодателю на email {$ce} и куратору ПРОСТАРТ.";
    return "Вакансия внешняя (сайт {$src}) — отклик получит куратор ПРОСТАРТ и передаст работодателю.";
}

/* Доставить сохранённый отклик: Telegram-чат организации / email / куратору (модератору). */
function tg_deliver_response(array $vacancy, array $item, ?array $sub, string $text): array {
    $telegramDelivered = false;
    $emailSent = false;
    $emailError = '';
    $teenLink = 'https://t.me/' . (string)$item['telegram'];
    if (($vacancy['kind'] ?? '') === 'org') {
        if ($sub && !empty($sub['chatId'])) {
            $sent = tg_send($sub['chatId'], $text);
            $telegramDelivered = is_array($sent) && !empty($sent['ok']);
        }
        $email = trim((string)($sub['email'] ?? ''));
        if ($email !== '') {
            $mr = send_response_email($vacancy, $item, $email, false);
            $emailSent = !empty($mr['sent']);
            $emailError = (string)($mr['error'] ?? '');
        }
        if (!$telegramDelivered && !$emailSent) {
            $extra = $email !== '' ? "\n\n⚠️ Письмо на email организации не отправлено" . ($emailError !== '' ? ': ' . $emailError : '') . ' — перешли ей отклик.' : '';
            $replyLink = 'https://t.me/' . TG_BOT_USERNAME . '?start=r_' . ($sub['replyToken'] ?? '');
            tg_notify_moderator($text . $extra . "\n\n⚠️ Организация ещё не подключила бота — перешли ей ссылку: {$replyLink}");
        }
    } else {
        $email = trim((string)($vacancy['contactEmail'] ?? ''));
        if ($email !== '') {
            $mr = send_response_email($vacancy, $item, $email, true);
            $emailSent = !empty($mr['sent']);
            $emailError = (string)($mr['error'] ?? '');
        }
        $src = ($item['gszUrl'] ?? '') !== '' ? (string)$item['gszUrl'] : (string)($item['sourceUrl'] ?? '');
        $linkLine = $src !== '' ? "\n\nВакансия: {$src}" : '';
        $mailLine = $email !== ''
            ? ($emailSent ? "\n📧 Письмо работодателю отправлено на {$email}." : "\n⚠️ Письмо работодателю на {$email} не отправлено" . ($emailError !== '' ? ': ' . $emailError : '') . '.')
            : '';
        tg_notify_moderator("📥 Отклик через бота на внешнюю вакансию «{$vacancy['title']}» ({$item['sourceName']})\n{$vacancy['employer']} · {$vacancy['city']}{$linkLine}\n\n👤 {$item['name']}\n💬 @{$item['telegram']}\n\n{$item['message']}\n\nНаписать: {$teenLink}\nПередай отклик работодателю и напиши подростку в Telegram.{$mailLine}");
    }
    return ['delivered' => $telegramDelivered || $emailSent, 'telegramDelivered' => $telegramDelivered, 'emailSent' => $emailSent, 'emailError' => $emailError];
}

/* Сохранить отклик из бота в db.responses и доставить: email/чат организации или куратору (модератору). */
function tg_store_response(array $vacancy, array $draft, $chatId): array {
    $item = [
        'id' => new_id(),
        'submissionId' => $vacancy['kind'] === 'org' ? (string)$vacancy['submissionId'] : '',
        'vacancyId' => (string)$vacancy['id'],
        'vacancyTitle' => (string)$vacancy['title'],
        'employer' => (string)$vacancy['employer'],
        'city' => (string)$vacancy['city'],
        'sourceName' => (string)($vacancy['sourceName'] ?? ''),
        'sourceUrl' => (string)($vacancy['sourceUrl'] ?? ''),
        'gszUrl' => (string)($vacancy['gszUrl'] ?? ''),
        'kind' => (string)$vacancy['kind'],
        'name' => (string)$draft['name'],
        'telegram' => (string)$draft['telegram'],
        'message' => (string)$draft['message'],
        'channel' => 'telegram-bot',
        'consent' => true,
        'createdAt' => iso_now(),
    ];
    $sub = null;
    update_db(function (array &$db) use ($item, $vacancy, &$sub): void {
        if ($vacancy['kind'] === 'org') {
            foreach ($db['submissions'] as $s) {
                if (is_array($s) && ($s['id'] ?? '') === $vacancy['submissionId']) { $sub = $s; break; }
            }
            if (!$sub || ($sub['status'] ?? '') !== 'approved') throw new HttpError(404, 'Вакансия не найдена или снята с публикации');
        }
        $db['responses'] = is_array($db['responses'] ?? null) ? $db['responses'] : [];
        array_unshift($db['responses'], $item);
        if (count($db['responses']) > 5000) $db['responses'] = array_slice($db['responses'], 0, 5000);
    });
    $text = "📬 Новый отклик на «{$vacancy['title']}»\n{$vacancy['employer']} · {$vacancy['city']}\n\n👤 {$item['name']}\n💬 @{$item['telegram']}\n\n{$item['message']}\n\nНаписать: https://t.me/{$item['telegram']}";
    $res = tg_deliver_response($vacancy, $item, $sub, $text);
    return ['delivered' => $res['delivered'], 'telegramDelivered' => $res['telegramDelivered'], 'emailSent' => $res['emailSent'], 'kind' => $vacancy['kind']];
}

/* Последние отклики для чата модератора/куратора (включая отклики на внешние вакансии). */
function tg_latest_responses(int $limit = 5): array {
    $db = load_db();
    $subs = [];
    foreach ($db['submissions'] as $s) if (is_array($s)) $subs[(string)($s['id'] ?? '')] = $s;
    $out = [];
    foreach ((array)($db['responses'] ?? []) as $r) {
        if (!is_array($r)) continue;
        $sub = $subs[(string)($r['submissionId'] ?? '')] ?? null;
        if ($sub) {
            if (empty($r['vacancyTitle'])) $r['vacancyTitle'] = (string)($sub['title'] ?? '');
            if (empty($r['employer'])) $r['employer'] = (string)($sub['employer'] ?? '');
        }
        $out[] = $r;
        if (count($out) >= $limit) break;
    }
    return $out;
}

function tg_response_line(array $r): string {
    $title = (string)($r['vacancyTitle'] ?? '');
    $employer = (string)($r['employer'] ?? '');
    $head = $title !== '' ? '«' . $title . '»' . ($employer !== '' ? ' — ' . $employer : '') . "\n" : '';
    $mark = ($r['kind'] ?? '') === 'external' ? ' · внешняя (передать работодателю)' : '';
    return "👤 {$r['name']} · @{$r['telegram']}{$mark}\n{$head}{$r['message']}\nНаписать: https://t.me/{$r['telegram']}";
}

function tg_handle_draft_message($chatId, string $text, array $draft, array $from): void {
    $vacancy = tg_resolve_vacancy((string)($draft['vacancyId'] ?? ''));
    if (!$vacancy) {
        tg_set_draft($chatId, null);
        tg_send($chatId, 'Вакансия больше неактуальна — отклик не отправлен. Выбери другую в каталоге: ' . TG_SITE_URL . '/#home');
        return;
    }
    $low = mb_strtolower($text, 'UTF-8');
    if (in_array($low, ['отмена', 'cancel'], true)) {
        tg_set_draft($chatId, null);
        tg_send($chatId, 'Хорошо, отклик отменён. Выбрать другую вакансию: ' . TG_SITE_URL . '/#home');
        return;
    }
    $step = (string)($draft['step'] ?? 'name');
    if ($step === 'name') {
        $name = trim((string)(preg_replace('/\s+/u', ' ', $text) ?? $text));
        $len = mb_strlen($name, 'UTF-8');
        if ($len < 2 || $len > 60) {
            tg_send($chatId, 'Имя должно быть от 2 до 60 символов. Напиши, как к тебе обращаться:');
            return;
        }
        $draft['name'] = $name;
        $selfTg = (string)($from['username'] ?? '');
        if (preg_match('/^[A-Za-z0-9_]{4,32}$/', $selfTg)) {
            // @username читается из профиля Telegram автоматически — шаг с ручным вводом не нужен.
            $draft['telegram'] = $selfTg;
            $draft['step'] = 'message';
            tg_set_draft($chatId, $draft);
            tg_send($chatId, "Шаг 2. Твой Telegram — @{$selfTg} (взяли из профиля Telegram). Напиши сообщение: пара слов о себе и почему тебе интересна эта вакансия (от 5 до 800 символов).");
            return;
        }
        $draft['step'] = 'telegram';
        tg_set_draft($chatId, $draft);
        tg_send($chatId, 'Шаг 2. В профиле Telegram не указан @username — напиши username без @ (4–32 латинские буквы, цифры или _). Туда напишет организация или куратор.');
        return;
    }
    if ($step === 'telegram') {
        $tg = ltrim($text, '@');
        if (!preg_match('/^[A-Za-z0-9_]{4,32}$/', $tg)) {
            tg_send($chatId, 'Не похоже на username Telegram. Пример: @ivan_teens (4–32 латинские буквы, цифры или _). Напиши ещё раз:');
            return;
        }
        $draft['telegram'] = $tg;
        $draft['step'] = 'message';
        tg_set_draft($chatId, $draft);
        tg_send($chatId, 'Шаг 3. Сообщение: пара слов о себе и почему тебе интересна эта вакансия (от 5 до 800 символов).');
        return;
    }
    if ($step === 'message') {
        $message = trim(str_replace("\r\n", "\n", $text));
        $len = mb_strlen($message, 'UTF-8');
        if ($len < 5 || $len > 800) {
            tg_send($chatId, 'Сообщение должно быть от 5 до 800 символов. Напиши чуть подробнее:');
            return;
        }
        $draft['message'] = $message;
        $draft['step'] = 'confirm';
        tg_set_draft($chatId, $draft);
        $note = tg_delivery_note($vacancy);
        tg_send($chatId, "Проверь отклик:\n\nВакансия: «{$vacancy['title']}»\n{$vacancy['employer']} · {$vacancy['city']}\nИмя: {$draft['name']}\nTelegram: @{$draft['telegram']}\nСообщение: {$draft['message']}\n\n{$note}\nПодтверждая, ты соглашаешься передать организации имя, @username и сообщение.\nОтправляем? Напиши «да» или «нет».");
        return;
    }
    if ($step === 'confirm') {
        if (in_array($low, ['нет', 'no', 'отмена', 'cancel', '-'], true)) {
            tg_set_draft($chatId, null);
            tg_send($chatId, 'Хорошо, отклик не отправлен. Выбрать другую вакансию: ' . TG_SITE_URL . '/#home');
            return;
        }
        if (!in_array($low, ['да', 'yes', 'ok', '+', 'отправить', 'отправляй', 'согласен', 'согласна'], true)) {
            tg_send($chatId, 'Напиши «да», чтобы отправить отклик, или «нет», чтобы отменить.');
            return;
        }
        try {
            $res = tg_store_response($vacancy, $draft, $chatId);
        } catch (Throwable $e) {
            tg_set_draft($chatId, null);
            if ($e instanceof HttpError && $e->status === 404) {
                tg_send($chatId, 'Вакансия уже снята с публикации — отклик не отправлен.');
                return;
            }
            throw $e;
        }
        tg_set_draft($chatId, null);
        if ($res['kind'] === 'org') {
            $employer = (string)$vacancy['employer'];
            $teen = (string)$draft['telegram'];
            if (!empty($res['emailSent']) && !empty($res['telegramDelivered'])) {
                tg_send($chatId, "✅ Отклик отправлен организации «{$employer}»: на email и в Telegram. Она напишет тебе в Telegram @{$teen}.");
            } elseif (!empty($res['emailSent'])) {
                tg_send($chatId, "✅ Отклик отправлен организации «{$employer}» на email. Она напишет тебе в Telegram @{$teen}.");
            } elseif (!empty($res['telegramDelivered'])) {
                tg_send($chatId, "✅ Отклик отправлен организации «{$employer}» в Telegram. Она напишет тебе в Telegram @{$teen}.");
            } else {
                tg_send($chatId, "✅ Отклик сохранён. Организация не указала email и пока не подключила Telegram — куратор ПРОСТАРТ передаст ей отклик и напишет тебе в Telegram @{$teen}.");
            }
        } elseif (!empty($res['emailSent'])) {
            tg_send($chatId, "✅ Отклик отправлен работодателю на email и передан куратору ПРОСТАРТ. Он напишет тебе в Telegram @{$draft['telegram']}, если понадобится уточнить детали.");
        } else {
            tg_send($chatId, "✅ Отклик сохранён и передан куратору ПРОСТАРТ. Он передаст его работодателю (сайт {$vacancy['sourceName']}) и напишет тебе в Telegram @{$draft['telegram']}, если понадобится уточнить детали.");
        }
        return;
    }
    tg_set_draft($chatId, null);
    tg_send($chatId, 'Что-то пошло не так. Начни заново: открой вакансию на сайте и нажми «Откликнуться через бота».');
}

function tg_handle_message(array $msg): void {
    $chatId = $msg['chat']['id'] ?? null;
    $text = trim((string)($msg['text'] ?? ''));
    if ($chatId === null || $text === '') return;
    $from = is_array($msg['from'] ?? null) ? $msg['from'] : [];
    $site = TG_SITE_URL;

    if ($text[0] !== '/') {
        $st = tg_load_state();
        $draft = $st['drafts'][(string)$chatId] ?? null;
        if (!is_array($draft)) return;
        $started = strtotime((string)($draft['startedAt'] ?? ''));
        if ($started !== false && (time() - $started) > 1800) {
            tg_set_draft($chatId, null);
            tg_send($chatId, 'Черновик отклика устарел. Открой вакансию на сайте и нажми «Откликнуться через бота» заново.');
            return;
        }
        tg_handle_draft_message($chatId, $text, $draft, $from);
        return;
    }

    $parts = preg_split('/\s+/u', $text);
    $first = $parts[0] ?? '';
    $arg = (string)($parts[1] ?? '');
    $cmd = strtolower(explode('@', $first)[0] ?? '');

    $userHelp = "Привет! Я бот проекта ПРОСТАРТ ✨\n\nТы подписан(а) на новости: буду присылать новые вакансии, отряды и фото с сайта.\n\nКоманды:\n/latest — последние опубликованные вакансии\n/stop — отписаться от рассылки\n/help — эта справка\n\nОткликнуться на вакансию можно кнопкой «Откликнуться через бота» в её окне на сайте.";
    $moderatorHelp = "Режим модератора включён ✅\n\nСюда будут приходить новые заявки от организаций, уведомления о решениях и отклики на внешние вакансии (ГСЗ).\nМодерация: {$site}/admin/\n\nКоманды:\n/pending — сколько заявок ждёт проверки\n/responses — последние 5 откликов\n/help — эта справка";

    if ($cmd === '/start') {
        // Отклик через бота: https://t.me/<bot>?start=v_<id> (заявка организации или внешняя вакансия из фида).
        if (str_starts_with($arg, 'v_')) {
            $vacancy = tg_resolve_vacancy(substr($arg, 2));
            if (!$vacancy) {
                tg_set_draft($chatId, null);
                tg_send($chatId, 'Вакансия не найдена или уже снята с публикации. Открой актуальную в каталоге: ' . $site . '/#home');
                return;
            }
            tg_set_draft($chatId, ['vacancyId' => $vacancy['id'], 'kind' => $vacancy['kind'], 'step' => 'name', 'name' => '', 'telegram' => '', 'message' => '', 'startedAt' => iso_now()]);
            $note = tg_delivery_note($vacancy);
            tg_send($chatId, "📝 Отклик на «{$vacancy['title']}»\n{$vacancy['employer']} · {$vacancy['city']}\n\n{$note}\n\nШаг 1. Как тебя зовут? Напиши имя (от 2 до 60 символов).\nОтменить: /cancel");
            return;
        }
        tg_set_draft($chatId, null);
        // Подключение чата организации к вакансии: ссылка https://t.me/<bot>?start=r_<token>.
        if (str_starts_with($arg, 'r_')) {
            $token = substr($arg, 2);
            $sub = null;
            $conflict = false;
            if (preg_match('/^[a-f0-9]{16}$/', $token)) {
                update_db(function (array &$db) use ($token, $chatId, $from, &$sub, &$conflict): void {
                    foreach ($db['submissions'] as $k => $s) {
                        if (!is_array($s) || ($s['replyToken'] ?? '') !== $token) continue;
                        if (!empty($s['chatId']) && (string)$s['chatId'] !== (string)$chatId) { $conflict = true; $sub = $s; return; }
                        $db['submissions'][$k]['chatId'] = $chatId;
                        $db['submissions'][$k]['chatUsername'] = (string)($from['username'] ?? '');
                        $db['submissions'][$k]['chatLinkedAt'] = iso_now();
                        $sub = $db['submissions'][$k];
                        return;
                    }
                });
            }
            if (!$sub) { tg_send($chatId, 'Ссылка для подключения недействительна или устарела. Попроси у модератора новую.'); return; }
            if ($conflict) { tg_send($chatId, 'Эта вакансия уже подключена к другому чату. Если это ошибка — напиши модератору.'); return; }
            $status = (string)($sub['status'] ?? 'pending');
            $tail = $status === 'approved' ? '' : "\n\n⏳ Заявка ещё на проверке — отклики начнут приходить после публикации.";
            tg_send($chatId, "✅ Чат подключён к вакансии «{$sub['title']}».\nСюда будут приходить отклики подростков: имя, @username и сообщение — сможешь ответить им в Telegram.\n\nКоманды:\n/responses — последние отклики\n/help — справка{$tail}");
            return;
        }
        if (tg_is_moderator($from)) {
            with_lock('tg-bot', function () use ($chatId): void {
                $st = tg_load_state();
                $st['moderatorChatId'] = $chatId;
                tg_save_state($st);
            });
            tg_send($chatId, $moderatorHelp);
            return;
        }
        with_lock('tg-bot', function () use ($chatId, $from): void {
            $st = tg_load_state();
            foreach ($st['subscribers'] as $x) if ((string)($x['chatId'] ?? '') === (string)$chatId) return;
            $st['subscribers'][] = ['chatId' => $chatId, 'username' => (string)($from['username'] ?? ''), 'since' => iso_now()];
            tg_save_state($st);
        });
        tg_send($chatId, $userHelp);
        return;
    }
    if ($cmd === '/cancel') {
        $st = tg_load_state();
        if (isset($st['drafts'][(string)$chatId])) {
            tg_set_draft($chatId, null);
            tg_send($chatId, 'Отклик отменён. Выбрать вакансию: ' . $site . '/#home');
        } else {
            tg_send($chatId, 'Сейчас нет начатого отклика. Открой вакансию на сайте и нажми «Откликнуться через бота».');
        }
        return;
    }
    if ($cmd === '/responses') {
        $db = load_db();
        $linked = [];
        foreach ($db['submissions'] as $s) {
            if (is_array($s) && (string)($s['chatId'] ?? '') === (string)$chatId) $linked[(string)($s['id'] ?? '')] = $s;
        }
        if (!$linked) {
            if (tg_is_moderator($from)) {
                $latest = tg_latest_responses(5);
                if (!$latest) { tg_send($chatId, 'Откликов пока нет.'); return; }
                $lines = array_map('tg_response_line', $latest);
                tg_send($chatId, "Последние отклики (включая внешние вакансии):\n\n" . implode("\n\n", $lines));
                return;
            }
            tg_send($chatId, 'Этот чат пока не подключён ни к одной вакансии. Открой ссылку от модератора.');
            return;
        }
        $titles = implode(', ', array_map(fn($s) => '«' . ($s['title'] ?? '') . '»', array_values($linked)));
        $list = [];
        foreach ((array)($db['responses'] ?? []) as $r) {
            if (is_array($r) && isset($linked[(string)($r['submissionId'] ?? '')])) $list[] = $r;
        }
        if (!$list) { tg_send($chatId, "Откликов на {$titles} пока нет."); return; }
        $lines = [];
        foreach (array_slice($list, 0, 5) as $r) {
            $vTitle = (string)($linked[(string)($r['submissionId'] ?? '')]['title'] ?? '');
            $lines[] = "👤 {$r['name']} · @{$r['telegram']}\n«{$vTitle}»\n{$r['message']}\nНаписать: https://t.me/{$r['telegram']}";
        }
        tg_send($chatId, "Последние отклики на {$titles}:\n\n" . implode("\n\n", $lines));
        return;
    }
    if ($cmd === '/help') { tg_send($chatId, tg_is_moderator($from) ? $moderatorHelp : $userHelp); return; }
    if ($cmd === '/stop') {
        with_lock('tg-bot', function () use ($chatId): void {
            $st = tg_load_state();
            $st['subscribers'] = array_values(array_filter($st['subscribers'], fn($x) => (string)($x['chatId'] ?? '') !== (string)$chatId));
            tg_save_state($st);
        });
        tg_send($chatId, 'Рассылка отключена. Чтобы снова подписаться — /start');
        return;
    }
    if ($cmd === '/pending' && tg_is_moderator($from)) {
        $db = load_db();
        $pending = 0;
        foreach ($db['submissions'] as $x) if (($x['status'] ?? '') === 'pending') $pending++;
        tg_send($chatId, "Заявок на проверке: {$pending}\n{$site}/admin/");
        return;
    }
    if ($cmd === '/latest') {
        $db = load_db();
        $list = [];
        foreach ($db['submissions'] as $v) {
            if (($v['status'] ?? '') === 'approved') $list[] = $v;
            if (count($list) >= 5) break;
        }
        if (!$list) { tg_send($chatId, 'Опубликованных вакансий пока нет. Как появятся — пришлю новость.'); return; }
        $lines = [];
        foreach ($list as $i => $v) {
            $pay = (string)($v['pay'] ?? '');
            $lines[] = ($i + 1) . '. ' . ($v['title'] ?? '') . ' — ' . ($v['employer'] ?? '') . ' (' . ($v['city'] ?? '') . ')' . ($pay !== '' ? ', ' . $pay : '');
        }
        tg_send($chatId, "Последние вакансии на сайте:\n\n" . implode("\n", $lines) . "\n\nВсе предложения: {$site}/#home");
        return;
    }
    tg_send($chatId, 'Не знаю такую команду. Напиши /help');
}

function tg_handle_update(array $update): void {
    if (isset($update['message']) && is_array($update['message'])) tg_handle_message($update['message']);
}
