<?php
declare(strict_types=1);
/* ПРОСТАРТ — PHP-бэкенд: конфигурация и общие утилиты.
   Требования: PHP 8.0+, расширения curl (Telegram и ИИ), mbstring, openssl (для https).
   Данные хранятся в JSON-файлах в server-data/ (как в Node-версии), поэтому переносить базу не нужно. */

if (PHP_VERSION_ID < 80000) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Нужен PHP 8.0 или новее'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!defined('ROOT')) define('ROOT', dirname(__DIR__, 2));

/* ---------- .env (KEY=VALUE), без перезаписи уже заданных переменных окружения ---------- */
$GLOBALS['PROSTART_ENV'] = [];
function env_value(string $key, string $default = ''): string {
    $v = getenv($key);
    if ($v !== false && $v !== '') return (string)$v;
    $v = $GLOBALS['PROSTART_ENV'][$key] ?? null;
    return ($v === null || $v === '') ? $default : (string)$v;
}
(function (): void {
    $file = ROOT . '/.env';
    if (!is_file($file)) return;
    $lines = @file($file, FILE_IGNORE_NEW_LINES) ?: [];
    foreach ($lines as $line) {
        if (str_starts_with(ltrim($line), '#')) continue;
        if (preg_match('/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/', $line, $m)) {
            if (getenv($m[1]) === false) $GLOBALS['PROSTART_ENV'][$m[1]] = preg_replace('/^["\']|["\']$/', '', $m[2]);
        }
    }
})();

define('DATA_DIR', ROOT . '/server-data');
define('UPLOAD_DIR', ROOT . '/uploads');
define('DB_FILE', DATA_DIR . '/db.json');
define('USERS_FILE', DATA_DIR . '/users.json');
define('TG_STATE_FILE', DATA_DIR . '/tg-bot.json');
define('SESSIONS_DIR', DATA_DIR . '/sessions');
define('RATE_FILE', DATA_DIR . '/rate.json');
define('AI_STATE_FILE', DATA_DIR . '/ai-state.json');
define('INITIAL_PASSWORD_FILE', DATA_DIR . '/admin-initial-password.txt');

define('COOKIE_SECURE', env_value('COOKIE_SECURE') === '1');   // включить при работе по HTTPS
define('TRUST_PROXY', env_value('TRUST_PROXY') === '1');       // только если сайт стоит за своим reverse proxy
define('SESSION_IDLE_MS', 2 * 60 * 60 * 1000);
define('SESSION_MAX_MS', 12 * 60 * 60 * 1000);
define('MAX_JSON', 100 * 1024);
define('MAX_UPLOAD_JSON', 6 * 1024 * 1024);
define('MAX_IMAGE', 4 * 1024 * 1024);
define('MAX_PDF', 8 * 1024 * 1024);
define('MAX_PDF_JSON', 12 * 1024 * 1024);
define('CATEGORIES', ['Первая работа', 'Стажировки', 'Подработка', 'IT и цифровые профессии', 'Работа без опыта', 'Студенческие отряды', 'Волонтёрство']);

/* Адрес API ИИ: AI_API_URL, иначе DEEPSEEK_BASE_URL (+ /chat/completions), иначе api.deepseek.com */
$prostartAiUrl = env_value('AI_API_URL');
if ($prostartAiUrl === '') {
    $prostartBase = rtrim(env_value('DEEPSEEK_BASE_URL'), '/');
    if ($prostartBase !== '') $prostartAiUrl = str_ends_with($prostartBase, '/chat/completions') ? $prostartBase : $prostartBase . '/chat/completions';
}
if ($prostartAiUrl === '') $prostartAiUrl = 'https://api.deepseek.com/chat/completions';
define('AI_KEY', env_value('DEEPSEEK_API_KEY'));
define('AI_URL', $prostartAiUrl);
define('AI_MODEL', env_value('DEEPSEEK_MODEL', 'deepseek-flash'));
define('AI_DAILY_LIMIT', ((int)env_value('AI_DAILY_LIMIT', '300')) ?: 300);

define('TG_TOKEN', env_value('TG_TOKEN'));
define('TG_MODERATOR_USERNAME', strtolower(ltrim(env_value('TG_MODERATOR_USERNAME'), '@')));
define('TG_BOT_USERNAME', ltrim(env_value('TG_BOT_USERNAME', 'prostartbrsmbot'), '@'));
define('TG_SITE_URL', rtrim(env_value('SITE_URL', 'http://127.0.0.1:3000'), '/'));
define('TG_WEBHOOK_SECRET', env_value('TG_WEBHOOK_SECRET'));   // необязательно; если пусто — выводится из TG_TOKEN

define('CSP', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'self'");

foreach ([DATA_DIR, UPLOAD_DIR, SESSIONS_DIR] as $prostartDir) {
    if (!is_dir($prostartDir)) @mkdir($prostartDir, 0775, true);
}
unset($prostartAiUrl, $prostartBase, $prostartDir);

require_once __DIR__ . '/mail.php';

/* ---------- ошибки ---------- */
class HttpError extends Exception {
    public int $status;
    public string $codeName;
    public function __construct(int $status, string $message, string $code = '') {
        parent::__construct($message);
        $this->status = $status;
        $this->codeName = $code;
    }
}

/* ---------- утилиты ---------- */
function now_ms(): int { return (int)round(microtime(true) * 1000); }

function iso_now(): string {
    $t = microtime(true);
    $sec = (int)floor($t);
    $ms = (int)floor(($t - $sec) * 1000);
    return gmdate('Y-m-d\TH:i:s', $sec) . sprintf('.%03dZ', $ms);
}

function new_id(): string { return bin2hex(random_bytes(8)); }

function clean($v, int $max, array $opts = []): string {
    $required = $opts['required'] ?? false;
    $label = $opts['label'] ?? 'Поле';
    $multiline = $opts['multiline'] ?? false;
    if (is_string($v)) $s = $v;
    elseif ($v === null) $s = '';
    elseif (is_bool($v)) $s = $v ? 'true' : 'false';
    elseif (is_scalar($v)) $s = (string)$v;
    else $s = '';
    if ($multiline) {
        $s = str_replace("\r\n", "\n", $s);
        $s = preg_replace('/(?:[^\S\n]|\x{00A0})+/u', ' ', $s) ?? $s;
        $s = preg_replace('/^[\s\x{00A0}\x{FEFF}]+|[\s\x{00A0}\x{FEFF}]+$/u', '', $s) ?? $s;
    } else {
        $s = preg_replace('/(?:\s|\x{00A0}|\x{FEFF})+/u', ' ', $s) ?? $s;
        $s = preg_replace('/^[\s\x{00A0}\x{FEFF}]+|[\s\x{00A0}\x{FEFF}]+$/u', '', $s) ?? $s;
    }
    if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $s)) throw new HttpError(400, "$label: недопустимые символы");
    if ($required && $s === '') throw new HttpError(400, "$label: обязательное поле");
    if (mb_strlen($s, 'UTF-8') > $max) throw new HttpError(400, "$label: не длиннее $max символов");
    return $s;
}

function valid_email(string $s): bool {
    return $s !== '' && strlen($s) <= 120 && preg_match('/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/', $s) === 1;
}

/* Нормализованная http(s)-ссылка. Возвращает '' для пустого значения. */
function clean_url($v, string $label): string {
    $s = clean($v, 300, ['label' => $label]);
    if ($s === '') return '';
    if (preg_match('/[\s\x00-\x1f]/', $s)) throw new HttpError(400, "$label: некорректная ссылка");
    $u = parse_url($s);
    if (!is_array($u) || empty($u['scheme']) || empty($u['host'])) throw new HttpError(400, "$label: некорректная ссылка");
    $scheme = strtolower((string)$u['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') throw new HttpError(400, "$label: ссылка должна начинаться с http:// или https://");
    $host = strtolower((string)$u['host']);
    if (!preg_match('/^[a-z0-9.-]+$/', $host)) throw new HttpError(400, "$label: некорректная ссылка");
    $port = isset($u['port']) ? ':' . (int)$u['port'] : '';
    $path = (string)($u['path'] ?? '');
    if ($path === '' || $path[0] !== '/') $path = '/' . $path;
    $query = isset($u['query']) ? '?' . $u['query'] : '';
    $frag = isset($u['fragment']) ? '#' . $u['fragment'] : '';
    return $scheme . '://' . $host . $port . $path . $query . $frag;
}

function client_ip(): string {
    if (TRUST_PROXY) {
        $xff = (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
        $first = trim(explode(',', $xff)[0] ?? '');
        if ($first !== '') return $first;
    }
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

/* Отправляет ответ и завершает запрос (аналог send() из server.js). */
function send(int $status, $body, array $headers = []): void {
    http_response_code($status);
    if (is_array($body) || is_object($body)) {
        header('Content-Type: application/json; charset=utf-8');
        $out = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    } else {
        header('Content-Type: text/plain; charset=utf-8');
        $out = (string)$body;
    }
    header('Cache-Control: no-store');
    foreach ($headers as $k => $v) header($k . ': ' . $v, false);
    echo $out;
    exit;
}

function read_json_body(int $limit): array {
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > $limit) throw new HttpError(413, 'Слишком большой запрос');
    $raw = file_get_contents('php://input');
    if ($raw === false) $raw = '';
    if (strlen($raw) > $limit) throw new HttpError(413, 'Слишком большой запрос');
    if (trim($raw) === '') return [];
    $data = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE) throw new HttpError(400, 'Некорректный JSON');
    return is_array($data) ? $data : [];
}

function same_origin(): bool {
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin === '') return true;
    $oh = parse_url($origin, PHP_URL_HOST);
    $op = parse_url($origin, PHP_URL_PORT);
    if (!is_string($oh) || $oh === '') return false;
    $originHost = strtolower($oh) . ($op ? ':' . $op : '');
    $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    return $originHost === $host;
}

/* Путь запроса. Если сайт лежит в подпапке (/prostart/api/public), префикс до /api/ отрезается. */
function route_path(): string {
    $uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $path = parse_url($uri, PHP_URL_PATH);
    if (!is_string($path) || $path === '') $path = '/';
    $pos = strpos($path, '/api/');
    if ($pos !== false && $pos > 0) $path = substr($path, $pos);
    return $path;
}

function session_token(): ?string {
    $t = $_COOKIE['ps_sid'] ?? null;
    return (is_string($t) && $t !== '') ? $t : null;
}

function find_index(array $list, string $id): int {
    foreach ($list as $i => $x) {
        if (is_array($x) && (string)($x['id'] ?? '') === $id) return (int)$i;
    }
    return -1;
}
