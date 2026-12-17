<?php
declare(strict_types=1);
/* Пароли администраторов. Новые пароли хранятся как password_hash() (bcrypt/argon2).
   Старые хэши Node-версии (scrypt$...) в PHP проверить нечем, если в сборке нет функции
   sodium_crypto_pwhash_scryptsalsa208sha256_ll: такой хэш не принимается. После перехода на PHP
   один раз задай новый пароль: php api/cli/set-password.php admin */

const DUMMY_HASH = '$2y$10$IbV2euXOeERNe6rOR7VSde7BTwX7plXXKlobND0wEbbpKRdgsGmbO';

function hash_password(string $pw): string {
    return password_hash($pw, PASSWORD_DEFAULT);
}

function verify_password($pw, $stored): bool {
    $stored = (string)$stored;
    $pw = (string)$pw;
    if (str_starts_with($stored, 'scrypt$')) {
        $parts = explode('$', $stored);
        if (count($parts) !== 3) return false;
        if (!function_exists('sodium_crypto_pwhash_scryptsalsa208sha256_ll')) return false;
        $salt = base64_decode($parts[1], true);
        $hash = base64_decode($parts[2], true);
        if ($salt === false || $hash === false || $hash === '') return false;
        try {
            $test = sodium_crypto_pwhash_scryptsalsa208sha256_ll($pw, $salt, 16384, 8, 1, strlen($hash));
        } catch (Throwable $e) {
            return false;
        }
        return hash_equals($hash, $test);
    }
    return password_verify($pw, $stored);
}

function password_problem($pw): string {
    if (!is_string($pw) || mb_strlen($pw, 'UTF-8') < 10) return 'Пароль должен быть не короче 10 символов.';
    if (mb_strlen($pw, 'UTF-8') > 128) return 'Пароль слишком длинный.';
    if (!preg_match('/[A-Za-zА-Яа-яЁё]/u', $pw) || !preg_match('/\d/', $pw)) return 'Пароль должен содержать буквы и цифры.';
    return '';
}

/* Первый запуск: если администраторов нет — создаём admin со случайным паролем.
   Пароль записывается в server-data/admin-initial-password.txt (закрыт от веба .htaccess) и в error_log. */
function ensure_admin(): void {
    if (load_users()) return;
    with_lock('users', function (): void {
        if (load_users()) return;
        $pw = str_replace(['+', '/', '='], 'x', base64_encode(random_bytes(9))) . '7';
        save_users([['login' => 'admin', 'hash' => hash_password($pw), 'mustChange' => true, 'createdAt' => iso_now()]]);
        $note = "Логин: admin\nПароль: {$pw}\nСмени пароль при первом входе (админка → «Пароль»), затем удали этот файл.\n";
        @file_put_contents(INITIAL_PASSWORD_FILE, $note);
        @chmod(INITIAL_PASSWORD_FILE, 0600);
        error_log('[ПРОСТАРТ] Создан администратор admin. Временный пароль записан в server-data/admin-initial-password.txt');
    });
}
