<?php
declare(strict_types=1);
/* Настроить Telegram webhook для работы бота на PHP-хостинге (без постоянного процесса):
       php api/cli/tg-setup.php            — установить webhook
       php api/cli/tg-setup.php --delete   — удалить webhook
       php api/cli/tg-setup.php --info     — показать текущий webhook
   Нужны TG_TOKEN и SITE_URL (публичный https-адрес сайта) в .env. */

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/store.php';
require __DIR__ . '/../lib/tg.php';

if (TG_TOKEN === '') {
    fwrite(STDERR, "Нет TG_TOKEN в .env\n");
    exit(1);
}

$args = array_slice($argv, 1);
try {
    if (in_array('--delete', $args, true)) {
        $r = tg_call('deleteWebhook', []);
        echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), "\n";
        exit(0);
    }
    if (in_array('--info', $args, true)) {
        $r = tg_call('getWebhookInfo', []);
        echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), "\n";
        exit(0);
    }
    if (!preg_match('#^https://#i', TG_SITE_URL)) {
        fwrite(STDERR, "SITE_URL в .env должен быть публичным https-адресом сайта (сейчас: " . TG_SITE_URL . ")\n");
        exit(1);
    }
    $url = TG_SITE_URL . '/api/tg/webhook';
    $r = tg_call('setWebhook', [
        'url' => $url,
        'secret_token' => tg_webhook_secret(),
        'allowed_updates' => ['message'],
    ]);
    echo "Webhook: {$url}\n";
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), "\n";
    if (!empty($r['ok'])) {
        echo "Готово. Сообщения боту теперь приходят на сайт; long polling запускать не нужно.\n";
        echo "Если раньше был запущен tg-poll.php или Node-версия с ботом — останови их, иначе Telegram вернёт конфликт getUpdates.\n";
    }
} catch (Throwable $e) {
    fwrite(STDERR, 'Ошибка: ' . $e->getMessage() . "\n");
    exit(1);
}
