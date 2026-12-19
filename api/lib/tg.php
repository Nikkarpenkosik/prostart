<?php
declare(strict_types=1);
/* ПРОСТАРТ — Telegram-бот @prostartbrsmbot (PHP-версия tg-bot.js).
   На хостинге работает через webhook: POST /api/tg/webhook с секретным заголовком Telegram
   (настраивается скриптом api/cli/tg-setup.php). Для локального запуска есть long polling: api/cli/tg-poll.php.
   - Модератор (username из TG_MODERATOR_USERNAME): уведомления о новых заявках и решениях.
   - Пользователи: /start — подписка на новости, /latest — последние вакансии, /stop — отписка. */

function tg_load_state(): array {
    $s = read_json_file(TG_STATE_FILE, []);
    if (!is_array($s)) $s = [];
    $subs = [];
    foreach ((array)($s['subscribers'] ?? []) as $sub) if (is_array($sub)) $subs[] = $sub;
    return ['moderatorChatId' => $s['moderatorChatId'] ?? null, 'subscribers' => $subs];
}

function tg_save_state(array $state): void {
    write_json_file(TG_STATE_FILE, [
        'moderatorChatId' => $state['moderatorChatId'] ?? null,
        'subscribers' => array_values((array)($state['subscribers'] ?? [])),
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

function tg_broadcast(string $text): void {
    if (TG_TOKEN === '') return;
    $state = tg_load_state();
    foreach ($state['subscribers'] as $sub) {
        $chatId = $sub['chatId'] ?? null;
        if (!$chatId) continue;
        $r = tg_send($chatId, $text);
        if (is_array($r) && (int)($r['error_code'] ?? 0) === 403) {
            /* пользователь заблокировал бота — убираем из подписчиков */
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

function tg_handle_message(array $msg): void {
    $chatId = $msg['chat']['id'] ?? null;
    $text = trim((string)($msg['text'] ?? ''));
    if ($chatId === null || $text === '' || $text[0] !== '/') return;
    $from = is_array($msg['from'] ?? null) ? $msg['from'] : [];
    $parts = preg_split('/\s+/u', $text);
    $first = $parts[0] ?? '';
    $arg = (string)($parts[1] ?? '');
    $cmd = strtolower(explode('@', $first)[0] ?? '');
    $site = TG_SITE_URL;

    $userHelp = "Привет! Я бот проекта ПРОСТАРТ ✨\n\nТы подписан(а) на новости: буду присылать новые вакансии, отряды и фото с сайта.\n\nКоманды:\n/latest — последние опубликованные вакансии\n/stop — отписаться от рассылки\n/help — эта справка";
    $moderatorHelp = "Режим модератора включён ✅\n\nСюда будут приходить новые заявки от организаций и уведомления о решениях.\nМодерация: {$site}/admin/\n\nКоманды:\n/pending — сколько заявок ждёт проверки\n/help — эта справка";

    if ($cmd === '/start') {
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
    if ($cmd === '/responses') {
        $db = load_db();
        $linked = [];
        foreach ($db['submissions'] as $s) {
            if (is_array($s) && (string)($s['chatId'] ?? '') === (string)$chatId) $linked[(string)($s['id'] ?? '')] = $s;
        }
        if (!$linked) { tg_send($chatId, 'Этот чат пока не подключён ни к одной вакансии. Открой ссылку от модератора.'); return; }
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
