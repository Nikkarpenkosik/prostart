<?php
declare(strict_types=1);
/* ПРОСТАРТ — хранилище: JSON-файлы в server-data/ с файловыми блокировками (без СУБД).
   Формат файлов совпадает с Node-версией: db.json, users.json, tg-bot.json. */

function read_json_file(string $file, $default = null) {
    if (!is_file($file)) return $default;
    $raw = @file_get_contents($file);
    if ($raw === false || trim($raw) === '') return $default;
    $d = json_decode($raw, true);
    return is_array($d) ? $d : $default;
}

function write_json_file(string $file, $data, int $mode = 0600): void {
    $dir = dirname($file);
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false) throw new RuntimeException('Не удалось сериализовать данные');
    $tmp = $file . '.tmp.' . getmypid() . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) throw new RuntimeException('Не удалось записать ' . basename($file));
    @chmod($tmp, $mode);
    if (!@rename($tmp, $file)) {
        @unlink($file);
        if (!@rename($tmp, $file)) { @unlink($tmp); throw new RuntimeException('Не удалось заменить ' . basename($file)); }
    }
    @chmod($file, $mode);
}

/* Эксклюзивная блокировка по имени (db, users, tg-bot, rate, ai-state, ...). */
function with_lock(string $name, callable $fn) {
    $lockFile = DATA_DIR . '/' . preg_replace('/[^a-z0-9_-]/i', '_', $name) . '.lock';
    $lock = @fopen($lockFile, 'c');
    if ($lock) @flock($lock, LOCK_EX);
    try {
        return $fn();
    } finally {
        if ($lock) { @flock($lock, LOCK_UN); @fclose($lock); }
    }
}

/* ---------- база контента ---------- */
function load_seed(): array {
    $seed = read_json_file(ROOT . '/data/seed-content.json', null);
    if (!is_array($seed)) {
        /* JSON-копии нет — пробуем прочитать data/seed-content.js как JSON (если он вдруг в JSON-формате) */
        $js = @file_get_contents(ROOT . '/data/seed-content.js');
        if (is_string($js)) {
            $start = strpos($js, '{'); $end = strrpos($js, '}');
            if ($start !== false && $end !== false && $end > $start) {
                $try = json_decode(substr($js, $start, $end - $start + 1), true);
                if (is_array($try)) $seed = $try;
            }
        }
    }
    if (!is_array($seed)) $seed = [];
    return [
        'gallery' => array_values((array)($seed['gallery'] ?? [])),
        'volunteers' => array_values((array)($seed['volunteers'] ?? [])),
        'volunteerCampaigns' => array_values((array)($seed['volunteerCampaigns'] ?? [])),
        'documents' => array_values((array)($seed['documents'] ?? [])),
    ];
}

function load_db(): array {
    $existing = read_json_file(DB_FILE, null);
    $seed = load_seed();
    if (!is_array($existing)) {
        $fresh = [
            'gallery' => $seed['gallery'],
            'volunteers' => $seed['volunteers'],
            'volunteerCampaigns' => $seed['volunteerCampaigns'],
            'documents' => $seed['documents'],
            'explanations' => [],
            'submissions' => [],
            'responses' => [],
        ];
        write_json_file(DB_FILE, $fresh);
        return $fresh;
    }
    $changed = false;
    $defaults = [
        'gallery' => $seed['gallery'],
        'volunteers' => $seed['volunteers'],
        'volunteerCampaigns' => $seed['volunteerCampaigns'],
        'documents' => $seed['documents'],
        'explanations' => [],
        'submissions' => [],
        'responses' => [],
    ];
    foreach ($defaults as $k => $def) {
        if (!isset($existing[$k]) || !is_array($existing[$k])) { $existing[$k] = $def; $changed = true; }
        else $existing[$k] = array_values($existing[$k]);
    }
    /* Заявки прошлых версий без токена подключения Telegram-бота получают токен при загрузке. */
    foreach ($existing['submissions'] as $i => $sub) {
        if (is_array($sub) && empty($sub['replyToken'])) {
            $existing['submissions'][$i]['replyToken'] = bin2hex(random_bytes(8));
            $changed = true;
        }
    }
    if ($changed) write_json_file(DB_FILE, $existing);
    return $existing;
}

/* Изменить базу под блокировкой. Колбэк получает $db по ссылке; при исключении изменения не сохраняются. */
function update_db(callable $fn): array {
    return with_lock('db', function () use ($fn) {
        $db = load_db();
        $fn($db);
        write_json_file(DB_FILE, $db);
        return $db;
    });
}

/* ---------- пользователи (администраторы) ---------- */
function load_users(): array {
    $u = read_json_file(USERS_FILE, []);
    return is_array($u) ? array_values(array_filter($u, 'is_array')) : [];
}
function save_users(array $users): void {
    write_json_file(USERS_FILE, array_values($users), 0600);
}

/* ---------- лимиты запросов (файл server-data/rate.json) ---------- */
function rate_mutate(callable $fn) {
    return with_lock('rate', function () use ($fn) {
        $db = read_json_file(RATE_FILE, []);
        if (!is_array($db)) $db = [];
        $res = $fn($db);
        write_json_file(RATE_FILE, $db);
        return $res;
    });
}

function rate_limited(string $key, int $max, int $windowMs): bool {
    $now = now_ms();
    return (bool)rate_mutate(function (array &$db) use ($key, $max, $windowMs, $now) {
        $arr = array_values(array_filter((array)($db[$key] ?? []), fn($t) => is_numeric($t) && $now - (int)$t < $windowMs));
        $db[$key] = $arr;
        return count($arr) >= $max;
    });
}

function hit(string $key, int $windowMs): void {
    $now = now_ms();
    rate_mutate(function (array &$db) use ($key, $windowMs, $now) {
        $arr = array_values(array_filter((array)($db[$key] ?? []), fn($t) => is_numeric($t) && $now - (int)$t < $windowMs));
        $arr[] = $now;
        $db[$key] = $arr;
        foreach ($db as $k => $v) {
            if ($k === $key) continue;
            $alive = array_filter((array)$v, fn($t) => is_numeric($t) && $now - (int)$t < 3600000);
            if (!$alive) unset($db[$k]);
        }
    });
}

/* ---------- сессии администратора (файлы в server-data/sessions) ---------- */
function session_file(string $token): string {
    return SESSIONS_DIR . '/' . hash('sha256', $token) . '.json';
}

function gc_sessions(): void {
    $now = now_ms();
    foreach ((array)glob(SESSIONS_DIR . '/*.json') as $f) {
        $s = read_json_file($f, null);
        if (!is_array($s) || $now - (int)($s['last'] ?? 0) > SESSION_IDLE_MS || $now - (int)($s['created'] ?? 0) > SESSION_MAX_MS) @unlink($f);
    }
}

function session_create(string $login): array {
    if (random_int(1, 20) === 1) gc_sessions();
    $token = bin2hex(random_bytes(32));
    $csrf = bin2hex(random_bytes(24));
    $now = now_ms();
    write_json_file(session_file($token), ['login' => $login, 'csrf' => $csrf, 'created' => $now, 'last' => $now]);
    return ['token' => $token, 'csrf' => $csrf, 'login' => $login];
}

function session_get(?string $token): ?array {
    if (!$token || !preg_match('/^[a-f0-9]{64}$/', $token)) return null;
    $f = session_file($token);
    $s = read_json_file($f, null);
    if (!is_array($s)) return null;
    $now = now_ms();
    if ($now - (int)($s['last'] ?? 0) > SESSION_IDLE_MS || $now - (int)($s['created'] ?? 0) > SESSION_MAX_MS) { @unlink($f); return null; }
    $s['last'] = $now;
    $s['token'] = $token;
    write_json_file($f, ['login' => $s['login'] ?? '', 'csrf' => $s['csrf'] ?? '', 'created' => (int)($s['created'] ?? $now), 'last' => $now]);
    return $s;
}

function session_delete(string $token): void {
    @unlink(session_file($token));
}

/* Закрыть все сессии пользователя, кроме текущей. */
function session_delete_others(string $login, string $keepToken): void {
    $keep = hash('sha256', $keepToken) . '.json';
    foreach ((array)glob(SESSIONS_DIR . '/*.json') as $f) {
        if (basename($f) === $keep) continue;
        $s = read_json_file($f, null);
        if (is_array($s) && ($s['login'] ?? '') === $login) @unlink($f);
    }
}

function cookie_str(string $token, int $maxAge): string {
    return 'ps_sid=' . $token . '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' . $maxAge . (COOKIE_SECURE ? '; Secure' : '');
}
