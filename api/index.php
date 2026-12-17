<?php
declare(strict_types=1);
/* ПРОСТАРТ — точка входа PHP-бэкенда. Все запросы /api/* (через .htaccess или router.php) попадают сюда. */

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/store.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/tg.php';
require __DIR__ . '/lib/validate.php';
require __DIR__ . '/lib/ai.php';
require __DIR__ . '/lib/routes.php';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Content-Security-Policy: ' . CSP);

try {
    ensure_admin();
    handle_api();
} catch (HttpError $e) {
    $body = ['error' => $e->getMessage()];
    if ($e->codeName !== '') $body['code'] = $e->codeName;
    send($e->status, $body);
} catch (Throwable $e) {
    error_log('[ПРОСТАРТ] ' . $e->getMessage() . ' в ' . $e->getFile() . ':' . $e->getLine());
    send(500, ['error' => 'Внутренняя ошибка сервера']);
}
