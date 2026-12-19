# PHP-версия бэкенда

Серверная часть «ПРОСТАРТ» переписана на PHP. Фронтенд (`index.html`, `app.js`, CSS, `admin/`) не менялся: PHP отвечает по тем же адресам `/api/...` и в том же формате JSON, что и `server.js`. Данные по-прежнему хранятся в JSON-файлах в `server-data/` — базу переносить не нужно, файлы `db.json`, `users.json`, `tg-bot.json` общие с Node-версией.

Что работает на PHP:

- публичный API `GET /api/public`;
- приём заявок `POST /api/submissions` (те же проверки, ловушка для ботов, лимит 5 заявок в час с IP; в ответе — `replyLink` вида `https://t.me/<бот>?start=r_<токен>`);
- отклики подростков на вакансии организаций `POST /api/responses` (валидация имени, `@username`, сообщения и согласия; только на одобренные заявки; лимит 3 отклика в час с IP; запись в `db.responses`; доставка в подключённый Telegram-чат организации и/или письмом на `email` из заявки; если не доставлено ни одним каналом — уведомление модератору со ссылкой для подключения; в ответе `{ ok, delivered, telegramDelivered, emailSent }`); редактирование email заявки в админке `POST /api/admin/submissions/:id/contact`;
- ИИ-помощник `POST /api/ai/explain` (DeepSeek через curl, кэш ответов в `db.json`, лимит 15 вопросов в час с IP и суточный `AI_DAILY_LIMIT`);
- вся админка: вход/выход, сессии, CSRF, смена пароля, `GET /api/admin/state`, загрузка фото и PDF, документы, пояснения ИИ, галерея, волонтёрские отряды, наборы волонтёров, модерация заявок, удаление неиспользуемых файлов;
- Telegram-бот: уведомления модератору и рассылка подписчикам, команды `/start`, `/start r_<токен>` (подключение чата организации к заявке), `/responses` (последние отклики по заявкам чата), `/help`, `/stop`, `/pending`, `/latest` — через **webhook** (рекомендуется для хостинга) или **long polling** (локально/на VPS).

## Требования к хостингу

- **PHP 8.0 или новее** (проверено на 8.3).
- Расширения: `curl` (Telegram и ИИ), `mbstring`, `openssl` (https-запросы к Telegram/DeepSeek). Остальное — встроенное ядро.
- **Apache** с `mod_rewrite` и `AllowOverride All` (или `FileInfo Options AuthConfig`) — обычная настройка shared-хостинга. Правила уже лежат в `.htaccess` в корне проекта.
- Права на запись для веб-сервера: каталоги `server-data/` и `uploads/` (и всё, что внутри). Обычно достаточно `775`.
- Для Telegram webhook и нормальной работы с HTTPS нужен публичный **https**-адрес сайта. При работе по HTTPS включи `COOKIE_SECURE=1` в `.env`.

Если на хостинге nginx (без Apache), `.htaccess` не действует — попроси поддержку или добавь в конфиг сайта:

```nginx
location /api/ {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root/api/index.php;
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;   # путь к PHP-FPM на твоём сервере
}
location ~ ^/(server-data|scripts|tests|docs|examples|templates|api/lib|api/cli)/ { deny all; }
location ~ /\.(?!well-known) { deny all; }
```

## Состав PHP-части

| Файл | Назначение |
|---|---|
| `.htaccess` | Переписывает `/api/*` на `api/index.php`; закрывает `server-data`, `scripts`, `tests`, `docs`, `.env`, `*.md`, `server.js` и т.п. |
| `api/index.php` | Единая точка входа API: заголовки безопасности (CSP и др.), обработка ошибок, вызов маршрутизатора. |
| `api/lib/bootstrap.php` | Загрузка `.env`, константы, `HttpError`, `clean()`, `clean_url()`, `send()`, чтение JSON-тела. |
| `api/lib/store.php` | JSON-хранилище с файловыми блокировками (`flock` + атомарная замена файла), сессии в `server-data/sessions/`, лимиты в `rate.json`. |
| `api/lib/auth.php` | Пароли (`password_hash`/`password_verify`), проверка сложности, создание первого администратора. |
| `api/lib/validate.php` | Валидация заявок и откликов, сущностей админки, загрузка изображений/PDF по сигнатуре файла, `public_payload()`. |
| `api/lib/mail.php` | Отправка писем: SMTP без внешних библиотек (`ssl`/STARTTLS `tls`/`none`, AUTH LOGIN/PLAIN), `mail()`, журнал `MAIL_LOG_FILE` и шаблон письма об отклике (`send_response_email()`). |
| `api/lib/ai.php` | Запрос к DeepSeek через curl, очистка ответа, кэш, суточный лимит. |
| `api/lib/tg.php` | Telegram Bot API: `sendMessage`, рассылка, команды бота, секрет webhook; доставка откликов (`tg_deliver_response()` — чат, email, куратор). |
| `api/lib/routes.php` | Все маршруты `/api/...` (порт `handleApi` из `server.js`). |
| `api/cli/set-password.php` | Создать администратора или сменить пароль из консоли. |
| `api/cli/tg-setup.php` | Установить/удалить/проверить Telegram webhook. |
| `api/cli/tg-poll.php` | Telegram-бот через long polling (если нельзя webhook). |
| `router.php` | Только для локального запуска `php -S` (на хостинге не используется). |
| `data/seed-content.json` | Стартовый контент для PHP (генерируется из `seed-content.js`: `npm run export-seed`). |

Защита `server-data/`, `api/lib/`, `api/cli/` продублирована отдельными `.htaccess` внутри этих папок — на случай, если корневой `.htaccess` не применяется.

## Установка на хостинг (Apache + PHP)

1. Загрузи файлы проекта в корень сайта (или подпапку — маршруты это учитывают) по FTP/через файловый менеджер. Не забудь `.htaccess` (он скрытый) и папку `api/`.
2. Проверь, что в корне есть `.env` (образец — `.env.example`). Заполни:
   - `SITE_URL=https://твой-домен` (без слэша в конце);
   - `TG_TOKEN`, `TG_MODERATOR_USERNAME`, при необходимости `TG_BOT_USERNAME` — для Telegram-бота;
   - `DEEPSEEK_API_KEY` (и при необходимости `DEEPSEEK_MODEL`) — для ИИ;
   - `MAIL_TRANSPORT` и `SMTP_*` / `MAIL_FROM` — чтобы письма организациям реально уходили (без них письма не отправляются, только пишутся в `server-data/mail-outbox.log`);
   - `COOKIE_SECURE=1`, если сайт работает по HTTPS.
   На хостинге без SSH `.env` можно создать через файловый менеджер. Файл закрыт от веба правилами `.htaccess`; не клади его в публичный git.
3. Убедись, что `uploads/` и `server-data/` доступны для записи PHP (например, `chmod 775`). Если на хостинге включён `open_basedir`, оба каталога должны быть внутри разрешённого пути (они внутри сайта).
4. **Первый вход в админку.** Пароли Node-версии хранились в формате `scrypt`, который PHP проверить не может. Два варианта:
   - если есть SSH/консоль хостинга: `php api/cli/set-password.php admin` — задать новый пароль (или создать другого администратора);
   - без SSH: удали `server-data/users.json` через файловый менеджер и открой сайт — PHP создаст администратора `admin` со случайным паролем и запишет его в `server-data/admin-initial-password.txt` (файл закрыт от веба). Войди с этим паролем, смени пароль в админке — файл удалится автоматически.
5. Открой сайт и админку: `https://твой-домен/` и `https://твой-домен/admin/`. Если главная показывает контент, а админка пускает по паролю — всё работает.
6. Telegram-бот (если нужен): в `.env` должны быть `TG_TOKEN`, `TG_MODERATOR_USERNAME`, публичный `SITE_URL` с `https://`. Затем один раз выполни `php api/cli/tg-setup.php` (с SSH) — он вызовет `setWebhook` с адресом `https://твой-домен/api/tg/webhook` и секретным заголовком. Проверить: `php api/cli/tg-setup.php --info`. Если раньше бот работал через Node-версию (`server.js`) — останови её, иначе Telegram вернёт конфликт. Напиши боту `/start` (подписчик) и `/start` с аккаунта модератора (привязка уведомлений), затем `/pending`, `/latest`.
   Без SSH webhook можно установить вручную: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://твой-домен/api/tg/webhook&secret_token=<секрет>&allowed_updates=["message"]`, где секрет — значение `TG_WEBHOOK_SECRET` из `.env` (если не задан — первые 32 символа `sha256("prostart-webhook|" + TG_TOKEN)`; проще задать `TG_WEBHOOK_SECRET` вручную).
   Отклики через бота на PHP работают через тот же webhook: ссылка из окна вакансии `https://t.me/<TG_BOT_USERNAME>?start=v_<id>` открывает пошаговый диалог (имя → сообщение → «да»/«нет»; `@username` бот берёт из профиля Telegram автоматически, ручной ввод — только если username в профиле не задан). Черновики хранятся в `server-data/tg-bot.json` → `drafts` (до 30 минут), `/cancel` отменяет отклик. Отклик на заявку организации (`sub-…`) сохраняется в `server-data/db.json` → `responses` и уходит в подключённый чат организации и на её `email` (если указан). Отклик на внешнюю вакансию (`gsz-…` из `data/vacancies.js`) сохраняется туда же, письмом уходит работодателю на `contactEmail` из фида (если импортёр нашёл email в карточке ГСЗ) и всегда передаётся модератору/куратору со ссылкой на первоисточник и отметкой, отправлено ли письмо. В чате модератора `/responses` показывает последние 5 откликов, включая внешние. Без `TG_TOKEN` сообщения не отправляются в Telegram, но отклики, письма и черновики сохраняются.
7. ИИ-помощник: после заполнения `DEEPSEEK_API_KEY` в админке `GET /api/admin/state` вернёт `aiEnabled: true`, кнопка «Спросить у ИИ» начнёт отвечать.

## Локальный запуск

```bash
php -S 127.0.0.1:3000 router.php      # или: npm run serve:php
```

- Сайт: http://127.0.0.1:3000/ , админка: http://127.0.0.1:3000/admin/
- `router.php` сам закрывает `.env`, `server-data`, `scripts`, `tests`, `docs`, `api/lib`, `api/cli` и отдаёт только публичные файлы — как это делает `server.js`.
- Если в PHP не включены `curl`/`mbstring`/`openssl`, включи их в `php.ini` (на Windows: `extension=curl`, `extension=mbstring`, `extension=openssl`, `extension_dir`).
- Node-версия (`node server.js`) продолжает работать как раньше; запускать обе одновременно на одном порту не нужно, база у них общая.

## Настройки `.env`

| Переменная | Назначение |
|---|---|
| `SITE_URL` | Публичный адрес сайта без слэша на конце. Используется в ссылках Telegram-сообщений и для webhook. |
| `TG_TOKEN` | Токен бота от @BotFather. Пусто — бот выключен. |
| `TG_MODERATOR_USERNAME` | Username модератора (без `@`) — ему приходят заявки и команды `/pending`. |
| `TG_BOT_USERNAME` | Имя бота без `@` для ссылок «подключить отклики» (по умолчанию `prostartbrsmbot`). |
| `TG_WEBHOOK_SECRET` | Необязательный секрет webhook (заголовок `X-Telegram-Bot-Api-Secret-Token`). Если пуст, выводится из `TG_TOKEN`. |
| `DEEPSEEK_API_KEY` | Ключ DeepSeek. Пусто — ИИ выключен, работают только сохранённые пояснения. |
| `DEEPSEEK_BASE_URL` | Базовый адрес API, по умолчанию `https://api.deepseek.com` (PHP сам добавит `/chat/completions`). |
| `DEEPSEEK_MODEL` | Модель DeepSeek, по умолчанию `deepseek-flash` (как в Node-версии). Название модели у DeepSeek меняется — актуальное смотри в api-docs.deepseek.com. |
| `AI_API_URL` | Полный URL API — приоритетнее `DEEPSEEK_BASE_URL`. |
| `AI_DAILY_LIMIT` | Новых вопросов к ИИ в сутки (по умолчанию 300; кэш не считается). |
| `COOKIE_SECURE` | `1` — cookie сессии только по HTTPS (обязательно на боевом https-сайте; для локального http оставь `0`). |
| `TRUST_PROXY` | `1` — брать IP из `X-Forwarded-For` (только если сайт за своим reverse proxy). |
| `MAIL_TRANSPORT` | Транспорт писем: `auto` (по умолчанию: `smtp` при заданном `SMTP_HOST`, иначе `mail()`, иначе `none`), `smtp`, `mail`, `log` (письмо пишется в `MAIL_LOG_FILE` и считается отправленным — для тестов) или `none`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP-сервер; порт по умолчанию 587 (для `ssl` — 465); `SMTP_SECURE=ssl` (порт 465), `tls` (STARTTLS) или `none`. |
| `SMTP_USER`, `SMTP_PASS` | Логин и пароль SMTP (если сервер требует авторизацию). |
| `MAIL_FROM`, `MAIL_FROM_NAME`, `MAIL_REPLY_TO` | Отправитель писем (по умолчанию `SMTP_USER`, имя «ПРОСТАРТ») и обратный адрес. |
| `MAIL_LOG_FILE` | Журнал исходящих писем (JSON-строки), по умолчанию `server-data/mail-outbox.log`. |

## Где что хранится

| Файл/каталог | Что внутри | В git? |
|---|---|---|
| `server-data/db.json` | Контент сайта, заявки, пояснения ИИ | да (стартовый), изменения на сервере — только на сервере |
| `server-data/users.json` | Администраторы (хэши паролей `password_hash`) | нет |
| `server-data/tg-bot.json` | chat_id модератора, подписчики рассылки, черновики откликов `drafts` | нет |
| `server-data/sessions/` | Файлы сессий админки (имя = sha256 токена) | нет |
| `server-data/rate.json` | Счётчики лимитов запросов | нет |
| `server-data/ai-state.json` | Суточный счётчик запросов к ИИ | нет |
| `server-data/mail-outbox.log` | Журнал исходящих писем (адресат, тема, текст) — в т. ч. при `MAIL_TRANSPORT=log/none` и ошибках SMTP | нет |
| `server-data/admin-initial-password.txt` | Временный пароль первого запуска (удаляется после смены) | нет |
| `uploads/` | Загруженные фото и PDF | нет (кроме демо-файлов) |

**Резервные копии:** достаточно копировать `server-data/` и `uploads/`.

## Безопасность

Перенесены все механизмы Node-версии:

- пароли — только в виде хэша (`password_hash`, bcrypt/argon2); сравнение через `hash_equals`/`password_verify`;
- сессия админки — в `HttpOnly; SameSite=Strict` cookie `ps_sid`, случайный 256-битный токен, простой 2 ч, максимум 12 ч; при смене пароля остальные сессии закрываются;
- CSRF-заголовок `X-CSRF-Token` для всех изменяющих запросов админки;
- проверка `Origin` для всех не-GET запросов (кроме Telegram webhook, который защищён секретным заголовком);
- лимиты: вход 8 попыток / 15 мин (на IP и на логин), смена пароля 5 / 15 мин, заявки 5 / час с IP, ИИ 15 / час с IP;
- загрузки проверяются по содержимому (сигнатуры JPEG/PNG/WebP/PDF), имена файлов случайные, размеры ограничены;
- неиспользуемые файлы в `uploads/` удаляются при редактировании/удалении записей;
- `.env`, `server-data/`, `scripts/`, `tests/`, `docs/`, `api/lib/`, `api/cli/`, `*.md`, `server.js` и др. закрыты от веба `.htaccess` (и дублирующими `.htaccess` в служебных папках);
- ответы API отдаются с `Cache-Control: no-store`, заголовками `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP;
- ошибки PHP пишутся в `error_log` хостинга, наружу отдаётся только «Внутренняя ошибка сервера».

## Отличия от Node-версии

- Файлы `server.js`, `auth.js`, `tg-bot.js`, `dev.js`, `set-password.js` оставлены в проекте как альтернатива; PHP-версия их не использует.
- Пароли: Node-хэши `scrypt` в PHP не проверяются — после перехода задай пароль заново (см. «Первый вход в админку»). Новые хэши — `password_hash`.
- Сессии, лимиты и суточный счётчик ИИ хранятся в файлах (`server-data/sessions/`, `rate.json`, `ai-state.json`), а не в памяти процесса, поэтому переживают перезапуск PHP и работают при нескольких PHP-FPM процессах.
- Telegram на хостинге работает через webhook (`/api/tg/webhook`), а не через постоянный polling; для локальной отладки есть `php api/cli/tg-poll.php`.
- Суточный лимит ИИ считается по UTC-дате (как в Node-версии).

## Проверка

- `api/lib/mail.php` использует только встроенные функции PHP (`stream_socket_client`, `stream_socket_enable_crypto`, `mail()`), без Composer и внешних библиотек. Письма содержат персональные данные подростка (имя, `@username`, сообщение) — журнал `server-data/mail-outbox.log` не публикуй и храни минимально необходимый срок.
- Синтаксис всех файлов: `php -l api/index.php` и т. д. (или `Get-ChildItem -Recurse -Filter *.php | % { php -l $_.FullName }`).
- Автотест: `tests/php-backend.test.js` поднимает встроенный сервер PHP на временной копии проекта (реальные `.env` и `server-data` не затрагиваются) и проверяет статику, закрытие служебных файлов, `/api/public`, валидацию заявок, вход, CSRF, модерацию, загрузки/удаление файлов, все CRUD админки, кэш ИИ, Telegram webhook (без реальной отправки), отклики организаций (ссылка-приглашение, привязка чата, лимиты, `/responses`), смену пароля и закрытие сессий, лимиты и CLI `set-password.php`.
  Запуск: `PHP_BIN=C:\path\to\php.exe node tests/php-backend.test.js` (если PHP не найден, тест выводит `SKIP` и завершается успешно). В `npm test` он включён последним.
