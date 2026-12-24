<?php
declare(strict_types=1);
/* ПРОСТАРТ — проверка данных, загрузки файлов и публичные представления (порт функций validate… и save… из server.js). */

/* ---------- загрузка изображений и PDF ---------- */
function detect_image(string $buf): ?string {
    if (strlen($buf) > 12 && ord($buf[0]) === 0xFF && ord($buf[1]) === 0xD8 && ord($buf[2]) === 0xFF) return 'jpg';
    if (strlen($buf) > 12 && substr($buf, 0, 8) === "\x89PNG\r\n\x1a\n") return 'png';
    if (strlen($buf) > 12 && substr($buf, 0, 4) === 'RIFF' && substr($buf, 8, 4) === 'WEBP') return 'webp';
    return null;
}

function save_image($dataUrl): string {
    if (!preg_match('/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/', (string)$dataUrl, $m)) {
        throw new HttpError(400, 'Нужна фотография в формате JPG, PNG или WebP');
    }
    $buf = base64_decode($m[2], true);
    if ($buf === false) throw new HttpError(400, 'Файл не похож на изображение');
    if (strlen($buf) > MAX_IMAGE) throw new HttpError(413, 'Фото больше 4 МБ');
    $ext = detect_image($buf);
    if (!$ext) throw new HttpError(400, 'Файл не похож на изображение');
    if (!is_dir(UPLOAD_DIR)) @mkdir(UPLOAD_DIR, 0775, true);
    $name = bin2hex(random_bytes(12)) . '.' . $ext;
    if (@file_put_contents(UPLOAD_DIR . '/' . $name, $buf) === false) throw new HttpError(500, 'Не удалось сохранить файл');
    return 'uploads/' . $name;
}

function save_pdf($dataUrl): string {
    if (!preg_match('/^data:application\/pdf;base64,([A-Za-z0-9+\/=]+)$/', (string)$dataUrl, $m)) {
        throw new HttpError(400, 'Нужен файл в формате PDF');
    }
    $buf = base64_decode($m[1], true);
    if ($buf === false) throw new HttpError(400, 'Файл не похож на PDF');
    if (strlen($buf) > MAX_PDF) throw new HttpError(413, 'PDF больше 8 МБ');
    if (substr($buf, 0, 5) !== '%PDF-') throw new HttpError(400, 'Файл не похож на PDF');
    if (!is_dir(UPLOAD_DIR)) @mkdir(UPLOAD_DIR, 0775, true);
    $name = bin2hex(random_bytes(12)) . '.pdf';
    if (@file_put_contents(UPLOAD_DIR . '/' . $name, $buf) === false) throw new HttpError(500, 'Не удалось сохранить файл');
    return 'uploads/' . $name;
}

const DOC_URL_RE = '/^(uploads|assets\/docs)\/[A-Za-z0-9._-]+\.pdf$/';
function check_doc_url($url): string {
    $s = clean($url, 200, ['label' => 'PDF']);
    if ($s === '') return '';
    if (!preg_match(DOC_URL_RE, $s) || !is_file(ROOT . '/' . $s)) throw new HttpError(400, 'PDF: файл не найден, загрузи его заново');
    return $s;
}

const IMG_URL_RE = '/^(uploads|assets\/(squads|volunteers|docs))\/[A-Za-z0-9._-]+$/';
function check_image_url($url, string $label): string {
    $s = clean($url, 200, ['required' => true, 'label' => $label]);
    if (!preg_match(IMG_URL_RE, $s) || !is_file(ROOT . '/' . $s)) throw new HttpError(400, "$label: фото не найдено, загрузи его заново");
    return $s;
}

function used_images(array $db): array {
    $set = [];
    foreach ((array)($db['gallery'] ?? []) as $g) $set[(string)($g['image'] ?? '')] = true;
    foreach ((array)($db['documents'] ?? []) as $d) { $set[(string)($d['file'] ?? '')] = true; $set[(string)($d['preview'] ?? '')] = true; }
    foreach ((array)($db['volunteers'] ?? []) as $v) foreach ((array)($v['photos'] ?? []) as $p) $set[(string)$p] = true;
    foreach ((array)($db['volunteerCampaigns'] ?? []) as $c) $set[(string)($c['image'] ?? '')] = true;
    return $set;
}

function drop_unused(array $db, array $urls): void {
    $used = used_images($db);
    foreach ($urls as $u) {
        if (is_string($u) && str_starts_with($u, 'uploads/') && !isset($used[$u])) {
            $p = ROOT . '/' . $u;
            if (is_file($p)) @unlink($p);
        }
    }
}

/* ---------- публичные данные ---------- */
function public_vacancy(array $s): array {
    $isVac = ($s['offerType'] ?? '') === 'vacancy';
    $desc = (string)($s['description'] ?? '');
    return [
        'id' => 'sub-' . ($s['id'] ?? ''),
        'title' => $s['title'] ?? '',
        'employer' => $s['employer'] ?? '',
        'city' => $s['city'] ?? '',
        'category' => ($s['sphere'] ?? '') !== '' ? $s['sphere'] : ($s['catalogCategory'] ?? ''),
        'catalogCategory' => $s['catalogCategory'] ?? '',
        'pay' => $s['pay'] ?? '',
        'schedule' => ($s['schedule'] ?? '') !== '' ? $s['schedule'] : 'График уточняется',
        'short' => mb_strlen($desc, 'UTF-8') > 140 ? mb_substr($desc, 0, 137, 'UTF-8') . '…' : $desc,
        'description' => $desc,
        'tag' => $isVac ? 'Вакансия' : 'Программа',
        'gszUrl' => $s['gszUrl'] ?? '',
        'requirements' => [],
        'ageLabel' => 'Возрастные условия уточняются у организатора',
        'detachment' => false,
        'internal' => true,
        'acceptsResponses' => true,
        'sourceName' => 'Заявка организации',
        /* email организации — служебный контакт для доставки откликов; в публичный API его не отдаём. */
    ];
}

function public_payload(): array {
    $db = load_db();
    $vacancies = [];
    foreach ($db['submissions'] as $s) {
        if (is_array($s) && ($s['status'] ?? '') === 'approved') $vacancies[] = public_vacancy($s);
    }
    return [
        'gallery' => array_values($db['gallery']),
        'documents' => array_values($db['documents']),
        'volunteers' => array_values($db['volunteers']),
        'volunteerCampaigns' => array_values($db['volunteerCampaigns']),
        'vacancies' => $vacancies,
        'botUsername' => TG_BOT_USERNAME,
    ];
}

/* ---------- валидация форм админки и заявок ---------- */
function validate_submission(array $b): ?array {
    if (!empty($b['website'])) return null; // ловушка для ботов — молча игнорируем
    $offerType = ($b['offerType'] ?? '') === 'opportunity' ? 'opportunity' : 'vacancy';
    $catalogCategory = clean($b['catalogCategory'] ?? null, 60, ['required' => true, 'label' => 'Категория']);
    if (!in_array($catalogCategory, CATEGORIES, true)) throw new HttpError(400, 'Категория: выбери значение из списка');
    $gszUrl = clean_url($b['gszUrl'] ?? null, 'Ссылка на запись ГСЗ');
    if ($offerType === 'vacancy') {
        if ($gszUrl === '') throw new HttpError(400, 'Для обычной вакансии нужна ссылка на запись в банке вакансий ГСЗ');
        $u = parse_url($gszUrl);
        if (strtolower((string)($u['host'] ?? '')) !== 'gsz.gov.by' || ($u['scheme'] ?? '') !== 'https') {
            throw new HttpError(400, 'Ссылка должна вести на https://gsz.gov.by/…');
        }
    }
    $telegram = ltrim(clean($b['telegram'] ?? null, 40, ['label' => 'Telegram организации']), '@');
    if ($telegram !== '' && !preg_match('/^[A-Za-z0-9_]{4,32}$/', $telegram)) {
        throw new HttpError(400, 'Telegram организации: укажи имя пользователя вида @organization');
    }
    $email = clean($b['email'] ?? null, 120, ['label' => 'Email организации']);
    if ($email !== '' && !valid_email($email)) throw new HttpError(400, 'Email организации: некорректный адрес');
    return [
        'id' => new_id(),
        'status' => 'pending',
        'createdAt' => iso_now(),
        'replyToken' => bin2hex(random_bytes(8)),
        'telegram' => $telegram,
        'email' => $email,
        'offerType' => $offerType,
        'catalogCategory' => $catalogCategory,
        'gszUrl' => $gszUrl,
        'title' => clean($b['title'] ?? null, 100, ['required' => true, 'label' => 'Название']),
        'employer' => clean($b['employer'] ?? null, 100, ['required' => true, 'label' => 'Организация']),
        'city' => clean($b['city'] ?? null, 60, ['required' => true, 'label' => 'Город']),
        'sphere' => clean($b['sphere'] ?? null, 60, ['label' => 'Сфера']),
        'pay' => clean($b['pay'] ?? null, 80, ['required' => true, 'label' => 'Оплата / условия']),
        'schedule' => clean($b['schedule'] ?? null, 80, ['label' => 'График']),
        'description' => clean($b['description'] ?? null, 1200, ['required' => true, 'label' => 'Описание', 'multiline' => true]),
    ];
}

/* Отклик подростка на вакансию организации (публичная форма на сайте).
   Контакт (@username) передаётся только этой организации — для ответа. */
function validate_response(array $b): ?array {
    if (!empty($b['website'])) return null; // ловушка для ботов
    $vacancyId = clean($b['vacancyId'] ?? null, 40, ['required' => true, 'label' => 'Вакансия']);
    if (!preg_match('/^sub-([a-z0-9]+)$/', $vacancyId, $m)) throw new HttpError(400, 'Вакансия не найдена');
    $name = clean($b['name'] ?? null, 60, ['required' => true, 'label' => 'Имя']);
    if (mb_strlen($name, 'UTF-8') < 2) throw new HttpError(400, 'Имя: не короче 2 символов');
    $telegram = ltrim(clean($b['telegram'] ?? null, 40, ['required' => true, 'label' => 'Твой Telegram']), '@');
    if (!preg_match('/^[A-Za-z0-9_]{4,32}$/', $telegram)) throw new HttpError(400, 'Telegram: укажи имя пользователя вида @username');
    $message = clean($b['message'] ?? null, 800, ['required' => true, 'label' => 'Сообщение', 'multiline' => true]);
    if (mb_strlen($message, 'UTF-8') < 5) throw new HttpError(400, 'Сообщение: напиши чуть подробнее (от 5 символов)');
    if (empty($b['consent'])) throw new HttpError(400, 'Нужно согласие на передачу контакта организации');
    return [
        'id' => new_id(),
        'submissionId' => $m[1],
        'name' => $name,
        'telegram' => $telegram,
        'message' => $message,
        'createdAt' => iso_now(),
    ];
}

function validate_gallery(array $b, ?array $existing): array {
    $image = !empty($b['image']) ? check_image_url($b['image'], 'Фото') : ($existing['image'] ?? null);
    if (!$image) throw new HttpError(400, 'Фото: обязательное поле');
    return [
        'id' => $existing ? $existing['id'] : new_id(),
        'image' => $image,
        'kind' => clean($b['kind'] ?? null, 60, ['required' => true, 'label' => 'Тип отряда']),
        'name' => clean($b['name'] ?? null, 80, ['required' => true, 'label' => 'Название отряда']),
        'school' => clean($b['school'] ?? null, 120, ['required' => true, 'label' => 'Учреждение образования']),
        'city' => clean($b['city'] ?? null, 60, ['required' => true, 'label' => 'Город']),
        'source' => array_key_exists('source', $b) ? clean_url($b['source'], 'Источник') : (string)($existing['source'] ?? ''),
    ];
}

function validate_squad(array $b, ?array $existing): array {
    $actionsIn = isset($b['actions']) && is_array($b['actions']) ? array_values($b['actions']) : [];
    if (count($actionsIn) > 8) throw new HttpError(400, 'Акций не больше 8');
    $photosIn = isset($b['photos']) && is_array($b['photos']) ? array_values($b['photos']) : [];
    if (count($photosIn) > 8) throw new HttpError(400, 'Фотографий не больше 8');
    $rawCount = $b['count'] ?? null;
    if ($rawCount === '' || $rawCount === null) $countRaw = 0;
    elseif (is_int($rawCount)) $countRaw = $rawCount;
    elseif (is_float($rawCount) && floor($rawCount) == $rawCount) $countRaw = (int)$rawCount;
    elseif (is_string($rawCount) && preg_match('/^\s*\d+\s*$/', $rawCount)) $countRaw = (int)$rawCount;
    else throw new HttpError(400, 'Число волонтёров: целое число от 0');
    if ($countRaw < 0 || $countRaw > 100000) throw new HttpError(400, 'Число волонтёров: целое число от 0');

    $actions = [];
    foreach ($actionsIn as $i => $a) {
        if (!is_array($a)) $a = [];
        $n = $i + 1;
        $o = [
            'tag' => clean($a['tag'] ?? null, 40, ['label' => "Акция {$n}: метка"]),
            'title' => clean($a['title'] ?? null, 120, ['required' => true, 'label' => "Акция {$n}: название"]),
            'text' => clean($a['text'] ?? null, 300, ['label' => "Акция {$n}: описание"]),
        ];
        $link = clean_url($a['link'] ?? null, "Акция {$n}: ссылка");
        if ($link !== '') {
            $o['link'] = $link;
            $linkText = clean($a['linkText'] ?? null, 60, ['label' => "Акция {$n}: текст ссылки"]);
            $o['linkText'] = $linkText !== '' ? $linkText : 'Источник ↗';
        }
        $actions[] = $o;
    }
    $photos = [];
    foreach ($photosIn as $p) $photos[] = check_image_url($p, 'Фото');

    return [
        'id' => $existing ? $existing['id'] : new_id(),
        'abbr' => clean($b['abbr'] ?? null, 12, ['required' => true, 'label' => 'Аббревиатура']),
        'city' => clean($b['city'] ?? null, 60, ['required' => true, 'label' => 'Город']),
        'title' => clean($b['title'] ?? null, 120, ['required' => true, 'label' => 'Название отряда']),
        'school' => clean($b['school'] ?? null, 120, ['required' => true, 'label' => 'Учреждение образования']),
        'count' => $countRaw,
        'description' => clean($b['description'] ?? null, 600, ['label' => 'Описание', 'multiline' => true]),
        'source' => array_key_exists('source', $b) ? clean_url($b['source'], 'Источник') : (string)($existing['source'] ?? ''),
        'actions' => $actions,
        'photos' => $photos,
    ];
}

function validate_campaign(array $b, ?array $existing): array {
    $image = !empty($b['image']) ? check_image_url($b['image'], 'Плакат') : ($existing['image'] ?? null);
    if (!$image) throw new HttpError(400, 'Плакат: обязательное поле');
    $benefits = isset($b['benefits']) && is_array($b['benefits']) ? array_values($b['benefits']) : [];
    if (count($benefits) > 6) throw new HttpError(400, 'Не больше 6 пунктов');
    $phone = clean($b['phone'] ?? null, 40, ['label' => 'Телефон']);
    if ($phone !== '' && !preg_match('/^\+?[0-9][0-9\s()\-]{5,39}$/', $phone)) throw new HttpError(400, 'Телефон: некорректный формат');
    $source = clean_url($b['source'] ?? null, 'Источник');
    if ($source === '') throw new HttpError(400, 'Источник: обязательное поле');
    $benefitList = [];
    foreach ($benefits as $x) $benefitList[] = clean($x, 180, ['required' => true, 'label' => 'Пункт']);
    return [
        'id' => $existing ? $existing['id'] : new_id(),
        'title' => clean($b['title'] ?? null, 160, ['required' => true, 'label' => 'Название']),
        'organization' => clean($b['organization'] ?? null, 160, ['required' => true, 'label' => 'Организация']),
        'city' => clean($b['city'] ?? null, 60, ['required' => true, 'label' => 'Город']),
        'description' => clean($b['description'] ?? null, 1200, ['required' => true, 'label' => 'Описание', 'multiline' => true]),
        'benefits' => $benefitList,
        'phone' => $phone,
        'source' => $source,
        'image' => $image,
        'createdAt' => $existing ? ($existing['createdAt'] ?? iso_now()) : iso_now(),
    ];
}

function validate_doc(array $b, ?array $existing): array {
    $file = check_doc_url($b['file'] ?? null);
    $preview = clean($b['preview'] ?? null, 200, ['label' => 'Превью']) !== '' ? check_image_url($b['preview'], 'Превью') : '';
    $link = clean_url($b['link'] ?? null, 'Ссылка');
    if ($file === '' && $link === '') throw new HttpError(400, 'Загрузи PDF или укажи ссылку на документ');
    $linkText = '';
    if ($link !== '') {
        $lt = clean($b['linkText'] ?? null, 40, ['label' => 'Текст ссылки']);
        $linkText = $lt !== '' ? $lt : 'Источник ↗';
    }
    return [
        'id' => $existing ? $existing['id'] : new_id(),
        'label' => clean($b['label'] ?? null, 60, ['label' => 'Метка']),
        'title' => clean($b['title'] ?? null, 200, ['required' => true, 'label' => 'Название документа']),
        'description' => clean($b['description'] ?? null, 700, ['label' => 'Описание', 'multiline' => true]),
        'file' => $file,
        'preview' => $preview,
        'link' => $link,
        'linkText' => $linkText,
    ];
}

function move_item(array &$list, string $id, $dir): void {
    $i = find_index($list, $id);
    if ($i < 0) throw new HttpError(404, 'Не найдено');
    $j = $dir === 'up' ? $i - 1 : $i + 1;
    if ($j < 0 || $j >= count($list)) return;
    [$list[$i], $list[$j]] = [$list[$j], $list[$i]];
}
