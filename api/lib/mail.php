<?php
declare(strict_types=1);
/* ПРОСТАРТ — отправка писем (PHP): SMTP без внешних библиотек, mail() или журнал.
   Настройки в .env:
     MAIL_TRANSPORT = auto (по умолчанию) | smtp | mail | log | none
       auto — smtp при заданном SMTP_HOST, иначе mail() если доступна, иначе none (письмо не уходит);
       log  — тестовый режим: письмо пишется в MAIL_LOG_FILE и считается отправленным;
     MAIL_FROM / MAIL_FROM_NAME / MAIL_REPLY_TO;
     SMTP_HOST / SMTP_PORT / SMTP_SECURE (ssl|tls|none) / SMTP_USER / SMTP_PASS. */

function mail_valid_address(string $email): string {
    $email = trim($email);
    return ($email !== '' && strlen($email) <= 254 && preg_match('/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/', $email) === 1) ? $email : '';
}

function mail_clean_header(string $value): string {
    $s = preg_replace('/[\r\n]+/', ' ', $value) ?? $value;
    $s = preg_replace('/\s+/', ' ', $s) ?? $s;
    return trim($s);
}

function mail_encode_header(string $value): string {
    $s = mail_clean_header($value);
    if (preg_match('/^[\x20-\x7E]*$/', $s) === 1) return $s;
    return '=?UTF-8?B?' . base64_encode($s) . '?=';
}

function mail_config(): array {
    $transport = strtolower(trim(env_value('MAIL_TRANSPORT', 'auto')));
    $from = mail_valid_address(env_value('MAIL_FROM', env_value('SMTP_USER')));
    if ($from === '') $from = 'no-reply@prostart.local';
    $fromName = mail_clean_header(env_value('MAIL_FROM_NAME', 'ПРОСТАРТ'));
    $replyTo = mail_valid_address(env_value('MAIL_REPLY_TO', $from));
    if ($transport === 'smtp') $selected = 'smtp';
    elseif ($transport === 'mail') $selected = 'mail';
    elseif ($transport === 'log') $selected = 'log';
    elseif ($transport === 'none') $selected = 'none';
    elseif ($transport === 'auto') {
        if (env_value('SMTP_HOST') !== '') $selected = 'smtp';
        elseif (function_exists('mail')) $selected = 'mail';
        else $selected = 'none';
    } else $selected = 'none';
    return ['transport' => $selected, 'from' => $from, 'fromName' => $fromName, 'replyTo' => $replyTo];
}

function mail_log_write(array $entry): void {
    $file = env_value('MAIL_LOG_FILE', ROOT . '/server-data/mail-outbox.log');
    $dir = dirname($file);
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $line = json_encode($entry, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($line !== false) @file_put_contents($file, $line . "\n", FILE_APPEND | LOCK_EX);
}

function mail_build_message(array $o): string {
    $from = (string)$o['from'];
    $domain = strtolower((string)(explode('@', mail_valid_address($from))[1] ?? 'localhost'));
    $headers = [
        'From: ' . ($o['fromName'] !== '' ? mail_encode_header((string)$o['fromName']) . ' ' : '') . '<' . $from . '>',
        'To: <' . $o['to'] . '>',
        'Subject: ' . mail_encode_header((string)$o['subject']),
        'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if (!empty($o['replyTo'])) $headers[] = 'Reply-To: <' . $o['replyTo'] . '>';
    $body = rtrim(chunk_split(base64_encode((string)$o['text']), 76, "\r\n"), "\r\n");
    return implode("\r\n", $headers) . "\r\n\r\n" . $body;
}

function mail_smtp_read($fp): array {
    $lines = [];
    $code = 0;
    while (($line = fgets($fp, 4096)) !== false) {
        $line = rtrim($line, "\r\n");
        $lines[] = $line;
        if (preg_match('/^(\d{3}) /', $line, $m) === 1) { $code = (int)$m[1]; break; }
    }
    return [$code, implode("\n", $lines)];
}

function mail_smtp_cmd($fp, string $line, array $expect, string $label): array {
    if (@fwrite($fp, $line . "\r\n") === false) throw new RuntimeException('SMTP ' . $label . ': запись не удалась');
    [$code, $text] = mail_smtp_read($fp);
    if (!in_array($code, $expect, true)) {
        $clean = preg_replace('/\s+/', ' ', $text) ?? $text;
        throw new RuntimeException('SMTP ' . $label . ': ' . mb_substr($clean, 0, 200, 'UTF-8'));
    }
    return [$code, $text];
}

function mail_smtp_send(array $cfg, string $recipient, string $subject, string $text, array $sc): array {
    $fp = null;
    try {
        $remote = ($sc['secure'] === 'ssl' ? 'ssl://' : 'tcp://') . $sc['host'] . ':' . $sc['port'];
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $sc['host']]]);
        $fp = @stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) throw new RuntimeException('SMTP: не удалось подключиться к ' . $sc['host'] . ':' . $sc['port'] . ($errstr !== '' ? ' (' . $errstr . ')' : ''));
        stream_set_timeout($fp, 15);
        [$code, $text0] = mail_smtp_read($fp);
        if ($code !== 220) throw new RuntimeException('SMTP: приветствие: ' . mb_substr(preg_replace('/\s+/', ' ', $text0) ?? $text0, 0, 160, 'UTF-8'));
        $ehloName = preg_replace('/[^A-Za-z0-9.-]/', '', (string)(explode('@', $cfg['from'])[1] ?? 'localhost')) ?: 'localhost';
        [, $ehlo] = mail_smtp_cmd($fp, 'EHLO ' . $ehloName, [250], 'EHLO');
        if ($sc['secure'] === 'tls') {
            if (stripos($ehlo, 'STARTTLS') === false) throw new RuntimeException('SMTP: сервер не поддерживает STARTTLS');
            mail_smtp_cmd($fp, 'STARTTLS', [220], 'STARTTLS');
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('SMTP: не удалось включить TLS');
            [, $ehlo] = mail_smtp_cmd($fp, 'EHLO ' . $ehloName, [250], 'EHLO');
        }
        if ($sc['user'] !== '') {
            if (preg_match('/\bAUTH\b[^\n]*\bPLAIN\b/i', $ehlo) === 1 && preg_match('/\bLOGIN\b/i', $ehlo) !== 1) {
                mail_smtp_cmd($fp, 'AUTH PLAIN ' . base64_encode("\0" . $sc['user'] . "\0" . $sc['pass']), [235], 'AUTH');
            } else {
                mail_smtp_cmd($fp, 'AUTH LOGIN', [334], 'AUTH');
                mail_smtp_cmd($fp, base64_encode($sc['user']), [334], 'AUTH user');
                mail_smtp_cmd($fp, base64_encode($sc['pass']), [235], 'AUTH pass');
            }
        }
        mail_smtp_cmd($fp, 'MAIL FROM:<' . $cfg['from'] . '>', [250], 'MAIL FROM');
        mail_smtp_cmd($fp, 'RCPT TO:<' . $recipient . '>', [250, 251], 'RCPT TO');
        mail_smtp_cmd($fp, 'DATA', [354], 'DATA');
        $message = mail_build_message(['from' => $cfg['from'], 'fromName' => $cfg['fromName'], 'replyTo' => $cfg['replyTo'], 'to' => $recipient, 'subject' => $subject, 'text' => $text]);
        $stuffed = preg_replace('/^\./m', '..', $message) ?? $message;
        if (@fwrite($fp, $stuffed . "\r\n.\r\n") === false) throw new RuntimeException('SMTP DATA: запись не удалась');
        [$code, $dataText] = mail_smtp_read($fp);
        if ($code !== 250) throw new RuntimeException('SMTP DATA: ' . mb_substr(preg_replace('/\s+/', ' ', $dataText) ?? $dataText, 0, 200, 'UTF-8'));
        try { mail_smtp_cmd($fp, 'QUIT', [221], 'QUIT'); } catch (Throwable $e) { /* письмо уже принято */ }
        @fclose($fp);
        return ['sent' => true, 'transport' => 'smtp'];
    } catch (Throwable $e) {
        if (is_resource($fp)) @fclose($fp);
        error_log('[mail] ' . $e->getMessage());
        return ['sent' => false, 'transport' => 'smtp', 'error' => $e->getMessage()];
    }
}

/* Отправляет письмо. Никогда не бросает исключение: возвращает ['sent'=>bool, 'transport'=>..., 'error'=>...]. */
function mail_send(string $to, string $subject, string $text): array {
    $recipient = mail_valid_address($to);
    if ($recipient === '') return ['sent' => false, 'transport' => '', 'error' => 'Некорректный email получателя'];
    $cfg = mail_config();
    $subject = mail_clean_header($subject);
    $entry = ['at' => iso_now(), 'to' => $recipient, 'from' => $cfg['from'], 'subject' => $subject, 'text' => $text];
    if ($cfg['transport'] === 'log') {
        mail_log_write($entry + ['transport' => 'log']);
        return ['sent' => true, 'transport' => 'log'];
    }
    if ($cfg['transport'] === 'none') {
        mail_log_write($entry + ['transport' => 'none']);
        return ['sent' => false, 'transport' => 'none', 'error' => 'Почта не настроена: укажи SMTP_HOST или MAIL_TRANSPORT=mail в .env'];
    }
    if ($cfg['transport'] === 'smtp') {
        $explicit = strtolower(trim(env_value('SMTP_SECURE')));
        $port = (int)env_value('SMTP_PORT', '0');
        if ($port <= 0) $port = $explicit === 'ssl' ? 465 : ($explicit === 'none' ? 25 : 587);
        $secure = ($explicit === 'starttls' || $explicit === 'tls') ? 'tls' : $explicit;
        if (!in_array($secure, ['ssl', 'tls', 'none'], true)) $secure = $port === 465 ? 'ssl' : ($port === 25 ? 'none' : 'tls');
        $host = trim(env_value('SMTP_HOST'));
        if ($host === '') {
            mail_log_write($entry + ['transport' => 'none']);
            return ['sent' => false, 'transport' => 'none', 'error' => 'SMTP_HOST не задан'];
        }
        return mail_smtp_send($cfg, $recipient, $subject, $text, [
            'host' => $host, 'port' => $port, 'secure' => $secure,
            'user' => env_value('SMTP_USER'), 'pass' => env_value('SMTP_PASS'),
        ]);
    }
    if ($cfg['transport'] === 'mail') {
        $headers = [
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            'From: ' . mail_encode_header($cfg['fromName']) . ' <' . $cfg['from'] . '>',
        ];
        if ($cfg['replyTo'] !== '') $headers[] = 'Reply-To: <' . $cfg['replyTo'] . '>';
        $encodedSubject = mail_encode_header($subject);
        $body = chunk_split(base64_encode($text), 76, "\r\n");
        $ok = @mail($recipient, $encodedSubject, $body, implode("\r\n", $headers));
        return $ok ? ['sent' => true, 'transport' => 'mail'] : ['sent' => false, 'transport' => 'mail', 'error' => 'Функция mail() не отправила письмо (проверь настройки почты хостинга)'];
    }
    return ['sent' => false, 'transport' => 'none', 'error' => 'Неизвестный транспорт почты'];
}

/* Письмо организации/работодателю об отклике подростка: имя, @username и вакансия. */
function response_email_text(array $vacancy, array $item, bool $external = false): array {
    $title = mail_clean_header((string)($vacancy['title'] ?? 'Вакансия'));
    $employer = mail_clean_header((string)($vacancy['employer'] ?? ''));
    $city = mail_clean_header((string)($vacancy['city'] ?? ''));
    $name = mail_clean_header((string)($item['name'] ?? ''));
    $telegram = ltrim((string)($item['telegram'] ?? ''), '@');
    $message = (string)($item['message'] ?? '');
    $subject = "Отклик на вакансию «{$title}»" . ($external ? ' (внешняя вакансия)' : '') . ' — ПРОСТАРТ';
    $place = $employer !== '' ? ' (' . $employer . ($city !== '' ? ', ' . $city : '') . ')' : '';
    $lines = [
        'Здравствуйте!', '',
        "На вакансию «{$title}»{$place} через сервис ПРОСТАРТ пришёл отклик.", '',
        "Имя: {$name}",
        "Telegram: @{$telegram} — https://t.me/{$telegram}", '',
        'Сообщение:', $message, '',
        "Ответить подростку можно в Telegram: https://t.me/{$telegram}",
    ];
    if (!empty($vacancy['gszUrl'])) $lines[] = 'Карточка вакансии на ГСЗ: ' . (string)$vacancy['gszUrl'];
    if ($external && !empty($vacancy['sourceName'])) $lines[] = 'Источник вакансии: ' . mail_clean_header((string)$vacancy['sourceName']);
    $lines[] = '';
    $lines[] = '—';
    $lines[] = 'ПРОСТАРТ · ' . (defined('TG_SITE_URL') ? TG_SITE_URL : 'https://prostart.by');
    return ['subject' => $subject, 'text' => implode("\n", $lines)];
}

function send_response_email(array $vacancy, array $item, string $to, bool $external = false): array {
    $mail = response_email_text($vacancy, $item, $external);
    return mail_send($to, $mail['subject'], $mail['text']);
}
