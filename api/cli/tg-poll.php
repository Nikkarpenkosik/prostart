<?php
declare(strict_types=1);
/* Telegram-бот через long polling — для локального запуска или хостинга, где можно держать
   постоянный процесс (php api/cli/tg-poll.php). На обычном shared-хостинге используй webhook:
   php api/cli/tg-setup.php  (см. docs/PHP-BACKEND.md). */

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/store.php';
require __DIR__ . '/../lib/tg.php';

if (TG_TOKEN === '') {
    fwrite(STDERR, "Telegram-бот: выключен (нет TG_TOKEN в .env)\n");
    exit(1);
}

$offsetFile = DATA_DIR . '/tg-offset.json';
$offsetState = read_json_file($offsetFile, ['offset' => 0]);
$offset = (int)($offsetState['offset'] ?? 0);
echo "Telegram-бот: запущен (long polling)\n";
echo TG_MODERATOR_USERNAME !== ''
    ? "Модератор: @" . TG_MODERATOR_USERNAME . "\n"
    : "Модератор не задан — добавь TG_MODERATOR_USERNAME в .env\n";

while (true) {
    try {
        $r = tg_call('getUpdates', ['offset' => $offset, 'timeout' => 25, 'allowed_updates' => ['message']]);
        if (empty($r['ok'])) throw new RuntimeException((string)($r['description'] ?? 'getUpdates failed'));
        foreach ((array)($r['result'] ?? []) as $upd) {
            if (!is_array($upd)) continue;
            $offset = (int)($upd['update_id'] ?? 0) + 1;
            write_json_file($offsetFile, ['offset' => $offset]);
            if (isset($upd['message']) && is_array($upd['message'])) {
                try {
                    tg_handle_message($upd['message']);
                } catch (Throwable $e) {
                    fwrite(STDERR, '[tg] ' . $e->getMessage() . "\n");
                }
            }
        }
    } catch (Throwable $e) {
        fwrite(STDERR, '[tg] polling: ' . $e->getMessage() . "\n");
        sleep(5);
    }
}
