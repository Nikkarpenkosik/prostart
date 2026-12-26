<?php
declare(strict_types=1);
/* Локальный запуск PHP-версии сайта без Apache:
       php -S 127.0.0.1:3000 router.php
   На хостинге этот файл не нужен: там статику отдаёт Apache/nginx, а /api/* переписывает .htaccess на api/index.php. */

$root = __DIR__;
$uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
$path = parse_url($uri, PHP_URL_PATH);
if (!is_string($path) || $path === '') $path = '/';

if ($path === '/api' || str_starts_with($path, '/api/')) {
    require $root . '/api/index.php';
    return true;
}

function router_not_found(): bool {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo 'Не найдено';
    return true;
}

$decoded = rawurldecode($path);
/* Закрываем то же, что закрывает .htaccess на хостинге: служебные файлы, .env, server-data, скрипты, документацию. */
if (preg_match('#(?:^|/)\.#', $decoded)
    || preg_match('#^/(?:server-data|scripts|tests|docs|examples|templates|api/lib|api/cli)(?:/|$)#', $decoded)
    || preg_match('#\.(?:md|lock)$#i', $decoded)
    || preg_match('#^/(?:server\.js|auth\.js|tg-bot\.js|dev\.js|set-password\.js|package(?:-lock)?\.json|router\.php)$#', $decoded)) {
    return router_not_found();
}

if ($decoded === '/admin') {
    header('Location: /admin/', true, 301);
    return true;
}
if (str_ends_with($decoded, '/')) $decoded .= 'index.html';

$realRoot = realpath($root);
$file = realpath($root . $decoded);
if ($realRoot === false || $file === false || !is_file($file) || !str_starts_with($file, $realRoot . DIRECTORY_SEPARATOR)) {
    return router_not_found();
}

/* Отдаём только публичные каталоги/файлы (как PUBLIC_TOP в server.js). */
$rel = str_replace('\\', '/', substr($file, strlen($realRoot) + 1));
$top = explode('/', $rel)[0];
$publicTop = ['index.html', 'styles.css', 'winter.css', 'app.js', 'winter.js', 'motion.js', 'demo-backend.js', 'site.webmanifest', 'data', 'assets', 'uploads', 'admin', 'downloads'];
if (!in_array($top, $publicTop, true)) return router_not_found();

$mime = [
    'html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
    'webp' => 'image/webp', 'svg' => 'image/svg+xml', 'pdf' => 'application/pdf', 'ico' => 'image/x-icon',
'webmanifest' => 'application/manifest+json; charset=utf-8',
    'woff2' => 'font/woff2', 'woff' => 'font/woff', 'ttf' => 'font/ttf', 'txt' => 'text/plain; charset=utf-8',
    'apk' => 'application/vnd.android.package-archive', 'ipa' => 'application/octet-stream',
];
$ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
$isUpload = $top === 'uploads';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Content-Security-Policy: ' . "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'self'");
header('Content-Type: ' . ($mime[$ext] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($file));
if ($isUpload) header('Cache-Control: public, max-age=604800, immutable');
elseif (in_array($ext, ['html', 'js', 'css'], true) || $top === 'admin') header('Cache-Control: no-store');
else header('Cache-Control: public, max-age=86400');
if ($ext === 'pdf') header('Content-Disposition: inline');

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method === 'HEAD') return true;
readfile($file);
return true;
