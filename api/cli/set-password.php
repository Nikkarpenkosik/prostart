<?php
declare(strict_types=1);
/* Создать администратора или сменить пароль (PHP-версия):
       php api/cli/set-password.php [логин]
       php api/cli/set-password.php admin --password="НовыйПароль123"
   После перехода с Node-версии запусти один раз: старый scrypt-хэш в PHP не проверяется. */

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/store.php';
require __DIR__ . '/../lib/auth.php';

function cli_prompt(string $question): string {
    echo $question;
    $line = fgets(STDIN);
    return $line === false ? '' : rtrim($line, "\r\n");
}

$login = '';
$password = '';
$fromArg = false;
foreach (array_slice($argv, 1) as $arg) {
    if (preg_match('/^--password=(.*)$/s', $arg, $mm)) { $password = $mm[1]; $fromArg = true; }
    elseif ($login === '' && $arg !== '' && $arg[0] !== '-') $login = trim($arg);
}
if ($login === '') $login = trim(cli_prompt('Логин: '));
$login = mb_strtolower($login, 'UTF-8');
if (!preg_match('/^[a-z0-9_.-]{3,32}$/', $login)) {
    fwrite(STDERR, "Логин: 3–32 символа, латиница, цифры, _ . -\n");
    exit(1);
}
if ($password === '' && !$fromArg) $password = cli_prompt('Новый пароль (не короче 10, буквы и цифры): ');
$problem = password_problem($password);
if ($problem !== '') { fwrite(STDERR, $problem . "\n"); exit(1); }
if (!$fromArg) {
    $again = cli_prompt('Повтори пароль: ');
    if ($again !== $password) { fwrite(STDERR, "Пароли не совпали\n"); exit(1); }
}

with_lock('users', function () use ($login, $password): void {
    $users = load_users();
    $found = false;
    foreach ($users as $k => $u) {
        if (($u['login'] ?? '') === $login) {
            $users[$k]['hash'] = hash_password($password);
            $users[$k]['mustChange'] = false;
            $found = true;
        }
    }
    if (!$found) $users[] = ['login' => $login, 'hash' => hash_password($password), 'mustChange' => false, 'createdAt' => iso_now()];
    save_users($users);
    echo $found ? "Пароль для «{$login}» изменён.\n" : "Администратор «{$login}» создан.\n";
});
@unlink(INITIAL_PASSWORD_FILE);
