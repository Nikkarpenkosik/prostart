'use strict';
/* Интеграционный тест PHP-бэкенда (api/index.php + router.php).
   Запускает встроенный сервер PHP на временной копии проекта и проверяет API, статику,
   права доступа, загрузки, Telegram webhook и CLI. Если PHP не найден — тест пропускается.
   Указать PHP вручную: PHP_BIN=C:\path\to\php.exe (и при необходимости PHP_INI=C:\path\to\php.ini). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE = path.join(os.tmpdir(), `prostart-php-test-${process.pid}`);
const PORT = 35000 + (process.pid % 1000);
const BASE = `http://127.0.0.1:${PORT}`;
let child, serverOutput = '';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function findPhp() {
  const candidates = [];
  if (process.env.PHP_BIN) candidates.push(process.env.PHP_BIN);
  candidates.push('php');
  if (process.platform === 'win32') {
    candidates.push('C:\\Users\\Public\\php83\\php.exe');
  }
  for (const bin of candidates) {
    try {
      const r = spawnSync(bin, ['-v'], { encoding: 'utf8' });
      if (r.status === 0 && /PHP \d/.test(r.stdout || '')) return bin;
    } catch { /* пробуем следующий */ }
  }
  return null;
}
const PHP_BIN = findPhp();
if (!PHP_BIN) {
  console.log('SKIP: PHP не найден (укажи PHP_BIN, чтобы запустить тест PHP-бэкенда)');
  process.exit(0);
}
function phpArgs() {
  const args = [];
  const ini = process.env.PHP_INI || (path.isAbsolute(PHP_BIN) ? path.join(path.dirname(PHP_BIN), 'php.ini') : '');
  if (ini && fs.existsSync(ini)) args.push('-c', ini);
  return args;
}
function phpRun(args, options = {}) {
  return spawnSync(PHP_BIN, [...phpArgs(), ...args], { encoding: 'utf8', ...options });
}

function request(method, route, body, session = {}, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const data = body == null ? '' : JSON.stringify(body);
    const headers = { ...extraHeaders };
    if (data) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(data); }
    if (session.cookie) headers.Cookie = session.cookie;
    if (session.csrf) headers['X-CSRF-Token'] = session.csrf;
    const req = http.request(BASE + route, { method, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        let parsed = buf.toString('utf8');
        if ((res.headers['content-type'] || '').includes('json')) {
          try { parsed = JSON.parse(parsed); } catch { /* оставляем текстом */ }
        }
        resolve({ status: res.statusCode, body: parsed, buf, headers: res.headers });
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode != null) throw new Error('PHP-сервер завершился до запуска:\n' + serverOutput);
    try { if ((await request('GET', '/api/public')).status === 200) return; } catch { /* ещё запускается */ }
    await delay(100);
  }
  throw new Error('PHP-сервер не запустился:\n' + serverOutput);
}
async function stopServer() {
  if (!child || child.exitCode != null) return;
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill();
  await Promise.race([exited, delay(3000)]);
}

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PDF_DATA = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n').toString('base64');
const SUBMISSION = {
  offerType: 'vacancy', catalogCategory: 'Первая работа', gszUrl: 'https://gsz.gov.by/vacancies/test-php',
  title: 'Тестовая вакансия PHP', employer: 'Тестовая организация', city: 'Гомель',
  sphere: 'Производство', pay: 'По договорённости', schedule: 'Полный день',
  description: 'Описание тестовой вакансии для проверки PHP-бэкенда.'
};
function readFixtureJson(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE, 'server-data', name), 'utf8'));
}
function mailLog() {
  try { return fs.readFileSync(path.join(FIXTURE, 'server-data', 'mail-outbox.log'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
  catch { return []; }
}
const FEED_ITEMS = (() => {
  const raw = fs.readFileSync(path.join(ROOT, 'data', 'vacancies.js'), 'utf8');
  return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).items;
})();
const FEED_ITEM = FEED_ITEMS.find(v => v && v.id && v.status === 'open' && v.sourceUrl && v.employer && v.city && (!v.validUntil || !Number.isFinite(Date.parse(v.validUntil)) || Date.parse(v.validUntil) > Date.now()));

async function run() {
  fs.rmSync(FIXTURE, { recursive: true, force: true });
  fs.cpSync(ROOT, FIXTURE, {
    recursive: true,
    filter: src => {
      const rel = path.relative(ROOT, src).replace(/\\/g, '/');
      if (rel === '.env' || rel === 'node_modules' || rel === '.git' || rel.startsWith('.git/')) return false;
      if (rel.startsWith('tests/.tmp-')) return false;
      return true;
    }
  });

  /* Изолированное окружение: без реальных токенов, чистое состояние */
  fs.writeFileSync(path.join(FIXTURE, '.env'), [
    `SITE_URL=${BASE}`,
    'TG_TOKEN=',
    'TG_MODERATOR_USERNAME=moderator',
    'TG_WEBHOOK_SECRET=test-secret',
    'DEEPSEEK_API_KEY=',
    'DEEPSEEK_BASE_URL=https://api.deepseek.com',
    'DEEPSEEK_MODEL=deepseek-chat',
    ''
  ].join('\n'));
  const dataDir = path.join(FIXTURE, 'server-data');
  for (const name of fs.readdirSync(dataDir)) {
    if (name === 'db.json') continue;
    fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(dataDir, 'tg-bot.json'), JSON.stringify({ moderatorChatId: null, subscribers: [] }));

  /* В копии фида добавляем email работодателя ГСЗ, чтобы проверить письмо по внешней вакансии. */
  const fixtureFeedPath = path.join(FIXTURE, 'data', 'vacancies.js');
  const fixtureFeedRaw = fs.readFileSync(fixtureFeedPath, 'utf8');
  const fixtureFeed = JSON.parse(fixtureFeedRaw.slice(fixtureFeedRaw.indexOf('{'), fixtureFeedRaw.lastIndexOf('}') + 1));
  const fixtureExt = fixtureFeed.items.find(v => v && v.id === FEED_ITEM.id);
  if (fixtureExt) {
    fixtureExt.contactEmail = 'gsz-emp@example.by';
    fs.writeFileSync(fixtureFeedPath, 'window.VACANCY_FEED = ' + JSON.stringify(fixtureFeed) + ';\n');
  }

  const hashRun = phpRun(['-r', "echo password_hash('AdminPass12345', PASSWORD_DEFAULT);"]);
  assert.equal(hashRun.status, 0, 'Не удалось вычислить хэш пароля через PHP: ' + hashRun.stderr);
  const adminHash = hashRun.stdout.trim();
  assert.match(adminHash, /^\$(2y|argon2)/);
  fs.writeFileSync(path.join(dataDir, 'users.json'), JSON.stringify([{ login: 'admin', hash: adminHash, mustChange: false }]));

  child = spawn(PHP_BIN, [...phpArgs(), '-S', `127.0.0.1:${PORT}`, 'router.php'], {
    cwd: FIXTURE,
    env: { ...process.env, TG_TOKEN: '', DEEPSEEK_API_KEY: '', TG_WEBHOOK_SECRET: 'test-secret', MAIL_TRANSPORT: 'log', MAIL_LOG_FILE: path.join(FIXTURE, 'server-data', 'mail-outbox.log'), MAIL_FROM: 'robot-php@prostart.by' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', chunk => { serverOutput += chunk; });
  child.stderr.on('data', chunk => { serverOutput += chunk; });

  try {
    await waitForServer();

    /* 1. Статика и защита служебных файлов */
    const home = await request('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.headers['content-type'], /text\/html/);
    assert.match(home.headers['content-security-policy'] || '', /default-src 'self'/);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.ok(home.buf.length > 1000, 'index.html должен отдаваться целиком');
    assert.equal((await request('GET', '/admin/')).status, 200);
    assert.equal((await request('GET', '/data/seed-content.json')).status, 200);
    const demoJs = await request('GET', '/demo-backend.js');
    assert.equal(demoJs.status, 200, 'demo-backend.js — часть фронтенда, он должен отдаваться');
    assert.match(demoJs.headers['content-type'], /javascript/);
    for (const secret of ['/.env', '/server-data/db.json', '/server-data/users.json', '/api/lib/routes.php', '/api/cli/set-password.php', '/scripts/import-vacancies.js', '/package.json', '/docs/VACANCY-SOURCES.md', '/router.php', '/tests/php-backend.test.js']) {
      const r = await request('GET', secret);
      assert.equal(r.status, 404, `Служебный путь ${secret} не должен отдаваться (получен ${r.status})`);
    }
    assert.equal((await request('GET', '/api/unknown')).status, 404);

    /* 2. Публичный API */
    const pub = await request('GET', '/api/public');
    assert.equal(pub.status, 200);
    for (const key of ['gallery', 'documents', 'volunteers', 'volunteerCampaigns', 'vacancies']) assert.ok(Array.isArray(pub.body[key]), `${key} должен быть массивом`);
    assert.deepEqual(pub.body.vacancies, []);
    assert.ok(pub.body.gallery.length > 0, 'Стартовый контент должен подтягиваться из seed-content.json');

    /* 3. Заявки: валидация, honeypot, чужие Origin */
    const bad1 = await request('POST', '/api/submissions', { ...SUBMISSION, gszUrl: '' });
    assert.equal(bad1.status, 400);
    assert.match(bad1.body.error, /ГСЗ/);
    const bad2 = await request('POST', '/api/submissions', { ...SUBMISSION, gszUrl: 'https://evil.example/vacancy' });
    assert.equal(bad2.status, 400);
    assert.match(bad2.body.error, /gsz\.gov\.by/);
    const foreign = await request('POST', '/api/submissions', SUBMISSION, {}, { Origin: 'https://evil.example' });
    assert.equal(foreign.status, 403, 'Запрос с чужого Origin должен отклоняться');
    const honeypot = await request('POST', '/api/submissions', { ...SUBMISSION, website: 'http://spam.example' });
    assert.equal(honeypot.status, 201, 'Ловушка для ботов отвечает 201, но ничего не сохраняет');
    const created = await request('POST', '/api/submissions', SUBMISSION);
    assert.equal(created.status, 201);
    assert.equal(created.body.ok, true);
    assert.match(created.body.replyLink, /^https:\/\/t\.me\/prostartbrsmbot\?start=r_[a-f0-9]{16}$/, 'Ответ на заявку содержит ссылку для подключения Telegram-бота');
    const badTgOrg = await request('POST', '/api/submissions', { ...SUBMISSION, telegram: 'not valid!' });
    assert.equal(badTgOrg.status, 400, 'Некорректный Telegram организации отклоняется');
    assert.match(badTgOrg.body.error, /Telegram организации/);
    const badEmailOrg = await request('POST', '/api/submissions', { ...SUBMISSION, email: 'not-an-email' });
    assert.equal(badEmailOrg.status, 400, 'Некорректный email организации отклоняется');
    assert.match(badEmailOrg.body.error, /Email организации/);

    /* 4. Вход в админку и сессии */
    const wrongLogin = await request('POST', '/api/admin/login', { login: 'admin', password: 'WrongPassword1' });
    assert.equal(wrongLogin.status, 401);
    assert.equal(wrongLogin.body.error, 'Неверный логин или пароль');
    assert.equal((await request('GET', '/api/admin/me')).status, 401);
    assert.equal((await request('GET', '/api/admin/state')).status, 401);
    const login0 = await request('POST', '/api/admin/login', { login: 'ADMIN', password: 'AdminPass12345' });
    assert.equal(login0.status, 200);
    assert.equal(login0.body.login, 'admin');
    assert.equal(login0.body.mustChange, false);
    assert.match(login0.body.csrf, /^[a-f0-9]{48}$/);
    const cookie0 = login0.headers['set-cookie'][0].split(';')[0];
    assert.match(login0.headers['set-cookie'][0], /HttpOnly/);
    assert.match(login0.headers['set-cookie'][0], /SameSite=Strict/);
    const login1 = await request('POST', '/api/admin/login', { login: 'admin', password: 'AdminPass12345' });
    const cookie1 = login1.headers['set-cookie'][0].split(';')[0];
    const session = { cookie: cookie1, csrf: login1.body.csrf };
    const session0 = { cookie: cookie0, csrf: login0.body.csrf };
    const me = await request('GET', '/api/admin/me', null, session);
    assert.equal(me.status, 200);
    assert.equal(me.body.login, 'admin');
    assert.equal(me.body.csrf, session.csrf);

    /* 5. Состояние админки, модерация заявок */
    const state = await request('GET', '/api/admin/state', null, session);
    assert.equal(state.status, 200);
    assert.equal(state.body.submissions.length, 1, 'Honeypot-заявка не должна сохраняться');
    assert.equal(state.body.submissions[0].title, SUBMISSION.title);
    assert.equal(state.body.submissions[0].status, 'pending');
    assert.equal(state.body.categories.length, 7);
    assert.equal(state.body.aiEnabled, false);
    const subId = state.body.submissions[0].id;
    const noCsrf = await request('POST', `/api/admin/submissions/${subId}/decision`, { status: 'approved', checked: true }, { cookie: session.cookie });
    assert.equal(noCsrf.status, 403, 'Без CSRF-заголовка изменение запрещено');
    const unchecked = await request('POST', `/api/admin/submissions/${subId}/decision`, { status: 'approved', checked: false }, session);
    assert.equal(unchecked.status, 400);
    assert.match(unchecked.body.error, /ГСЗ/);
    const badStatus = await request('POST', `/api/admin/submissions/${subId}/decision`, { status: 'weird' }, session);
    assert.equal(badStatus.status, 400);
    const approved = await request('POST', `/api/admin/submissions/${subId}/decision`, { status: 'approved', checked: true, note: 'Проверено' }, session);
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, 'approved');
    assert.equal(approved.body.checked, true);
    assert.equal(approved.body.reviewedBy, 'admin');
    const pub2 = await request('GET', '/api/public');
    const vac = pub2.body.vacancies.find(v => v.id === 'sub-' + subId);
    assert.ok(vac, 'Одобренная заявка должна появиться в /api/public');
    assert.equal(vac.tag, 'Вакансия');
    assert.equal(vac.gszUrl, SUBMISSION.gszUrl);
    assert.equal(vac.schedule, SUBMISSION.schedule);
    const rejected = await request('POST', `/api/admin/submissions/${subId}/decision`, { status: 'pending', note: '' }, session);
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.status, 'pending');
    assert.equal((await request('GET', '/api/public')).body.vacancies.length, 0);
    const deletedSub = await request('DELETE', `/api/admin/submissions/${subId}`, null, session);
    assert.equal(deletedSub.status, 200);
    assert.equal((await request('DELETE', `/api/admin/submissions/${subId}`, null, session)).status, 404);

    /* 6. Загрузки, галерея, документы, волонтёры, наборы, пояснения */
    const badUpload = await request('POST', '/api/admin/upload', { dataUrl: 'data:image/png;base64,AAAA' }, session);
    assert.equal(badUpload.status, 400);
    const upload1 = await request('POST', '/api/admin/upload', { dataUrl: 'data:image/png;base64,' + PNG_1PX }, session);
    assert.equal(upload1.status, 201);
    assert.match(upload1.body.url, /^uploads\/[a-f0-9]{24}\.png$/);
    const imgGet = await request('GET', '/' + upload1.body.url);
    assert.equal(imgGet.status, 200);
    assert.equal(imgGet.headers['content-type'], 'image/png');
    assert.match(imgGet.headers['cache-control'] || '', /immutable/);
    assert.ok(imgGet.buf.equals(Buffer.from(PNG_1PX, 'base64')));

    const gallery = await request('POST', '/api/admin/gallery', {
      image: upload1.body.url, kind: 'Студенческий отряд', name: 'PHP-отряд', school: 'Тестовое учреждение', city: 'Гомель', source: 'https://example.com/squad'
    }, session);
    assert.equal(gallery.status, 201);
    assert.equal(gallery.body.source, 'https://example.com/squad');
    assert.equal(gallery.body.id.length, 16);
    const galleryUpd = await request('PUT', `/api/admin/gallery/${gallery.body.id}`, {
      image: upload1.body.url, kind: 'Студенческий отряд', name: 'PHP-отряд (обновлён)', school: 'Тестовое учреждение', city: 'Гомель'
    }, session);
    assert.equal(galleryUpd.status, 200);
    assert.equal(galleryUpd.body.source, 'https://example.com/squad', 'PUT без source не должен стирать источник');
    assert.equal(galleryUpd.body.image, upload1.body.url);
    const galleryDel = await request('DELETE', `/api/admin/gallery/${gallery.body.id}`, null, session);
    assert.equal(galleryDel.status, 200);
    assert.equal((await request('GET', '/' + upload1.body.url)).status, 404, 'Неиспользуемое фото должно удаляться с диска');
    assert.equal((await request('DELETE', `/api/admin/gallery/${gallery.body.id}`, null, session)).status, 404);

    assert.equal((await request('POST', '/api/admin/upload-doc', { dataUrl: 'data:application/pdf;base64,AAAA' }, session)).status, 400);
    const pdf = await request('POST', '/api/admin/upload-doc', { dataUrl: 'data:application/pdf;base64,' + PDF_DATA }, session);
    assert.equal(pdf.status, 201);
    assert.match(pdf.body.url, /^uploads\/[a-f0-9]{24}\.pdf$/);
    const pdfGet = await request('GET', '/' + pdf.body.url);
    assert.equal(pdfGet.status, 200);
    assert.equal(pdfGet.headers['content-type'], 'application/pdf');
    assert.equal(pdfGet.headers['content-disposition'], 'inline');
    const docBad = await request('POST', '/api/admin/documents', { title: 'Без файла и ссылки' }, session);
    assert.equal(docBad.status, 400);
    assert.match(docBad.body.error, /Загрузи PDF или укажи ссылку/);
    const doc1 = await request('POST', '/api/admin/documents', { label: 'Документ', title: 'PHP-документ', description: 'Описание', file: pdf.body.url, preview: '', link: '', linkText: '' }, session);
    assert.equal(doc1.status, 201);
    assert.equal(doc1.body.linkText, '');
    const doc2 = await request('POST', '/api/admin/documents', { title: 'Документ-ссылка', link: 'https://example.com/doc' }, session);
    assert.equal(doc2.status, 201);
    assert.equal(doc2.body.linkText, 'Источник ↗');
    assert.equal(doc2.body.link, 'https://example.com/doc');
    assert.equal((await request('POST', `/api/admin/documents/${doc2.body.id}/move`, { dir: 'up' }, session)).status, 200);
    let st = await request('GET', '/api/admin/state', null, session);
    const docsOrder = st.body.documents.map(d => d.id);
    assert.ok(docsOrder.indexOf(doc2.body.id) < docsOrder.indexOf(doc1.body.id), 'Перемещение должно менять порядок документов');
    const docUpd = await request('PUT', `/api/admin/documents/${doc1.body.id}`, { label: 'Документ', title: 'PHP-документ 2', description: 'Описание', file: pdf.body.url, preview: '', link: '', linkText: '' }, session);
    assert.equal(docUpd.status, 200);
    assert.equal(docUpd.body.title, 'PHP-документ 2');
    assert.equal(docUpd.body.file, pdf.body.url);
    assert.equal((await request('DELETE', `/api/admin/documents/${doc1.body.id}`, null, session)).status, 200);
    assert.equal((await request('GET', '/' + pdf.body.url)).status, 404, 'PDF удалённого документа должен удаляться с диска');
    assert.equal((await request('DELETE', `/api/admin/documents/${doc1.body.id}`, null, session)).status, 404);

    const upload2 = await request('POST', '/api/admin/upload', { dataUrl: 'data:image/png;base64,' + PNG_1PX }, session);
    const squadBad = await request('POST', '/api/admin/volunteers', { abbr: 'ТЕСТ', title: 'Отряд', school: 'Учреждение', city: 'Гомель', count: 1.5, actions: [], photos: [] }, session);
    assert.equal(squadBad.status, 400);
    const squadBad2 = await request('POST', '/api/admin/volunteers', { abbr: 'ТЕСТ', title: 'Отряд', school: 'Учреждение', city: 'Гомель', count: 1, actions: Array.from({ length: 9 }, () => ({ title: 'Акция' })), photos: [] }, session);
    assert.equal(squadBad2.status, 400);
    assert.match(squadBad2.body.error, /Акций не больше 8/);
    const squad = await request('POST', '/api/admin/volunteers', {
      abbr: 'ТЕСТ', title: 'PHP-волонтёры', school: 'Тестовое учреждение', city: 'Гомель', count: '10', description: '',
      actions: [{ tag: 'Акция', title: 'Помощь', text: 'Текст', link: 'https://example.com/act' }],
      photos: [upload2.body.url], source: 'https://example.com/volunteer'
    }, session);
    assert.equal(squad.status, 201);
    assert.equal(squad.body.count, 10);
    assert.equal(squad.body.actions[0].linkText, 'Источник ↗');
    assert.equal(squad.body.source, 'https://example.com/volunteer');
    const squadUpd = await request('PUT', `/api/admin/volunteers/${squad.body.id}`, {
      abbr: 'ТЕСТ', title: 'PHP-волонтёры 2', school: 'Тестовое учреждение', city: 'Гомель', count: 12, description: '',
      actions: squad.body.actions, photos: squad.body.photos
    }, session);
    assert.equal(squadUpd.status, 200);
    assert.equal(squadUpd.body.source, 'https://example.com/volunteer', 'PUT волонтёров без source не должен стирать источник');
    assert.equal(squadUpd.body.count, 12);
    assert.equal((await request('POST', `/api/admin/volunteers/${squad.body.id}/move`, { dir: 'up' }, session)).status, 200);
    assert.equal((await request('DELETE', `/api/admin/volunteers/${squad.body.id}`, null, session)).status, 200);
    assert.equal((await request('GET', '/' + upload2.body.url)).status, 404, 'Фото удалённого отряда должно удаляться с диска');

    const upload3 = await request('POST', '/api/admin/upload', { dataUrl: 'data:image/png;base64,' + PNG_1PX }, session);
    const campaignBase = {
      title: 'PHP-набор волонтёров', organization: 'Тестовая организация', city: 'Гомель',
      description: 'Проверка публикации набора волонтёров через PHP.', benefits: ['Опыт', 'Команда'], phone: '+375 (23) 256-85-71',
      source: 'https://example.com/campaign', image: upload3.body.url
    };
    const campBadPhone = await request('POST', '/api/admin/volunteer-campaigns', { ...campaignBase, phone: 'не телефон' }, session);
    assert.equal(campBadPhone.status, 400);
    assert.match(campBadPhone.body.error, /Телефон/);
    const campNoSource = await request('POST', '/api/admin/volunteer-campaigns', { ...campaignBase, source: '' }, session);
    assert.equal(campNoSource.status, 400);
    assert.match(campNoSource.body.error, /Источник/);
    const camp = await request('POST', '/api/admin/volunteer-campaigns', campaignBase, session);
    assert.equal(camp.status, 201);
    assert.equal(camp.body.phone, '+375 (23) 256-85-71');
    assert.ok((await request('GET', '/api/public')).body.volunteerCampaigns.some(c => c.id === camp.body.id));
    const campUpd = await request('PUT', `/api/admin/volunteer-campaigns/${camp.body.id}`, { ...campaignBase, title: 'PHP-набор (обновлён)' }, session);
    assert.equal(campUpd.status, 200);
    assert.equal(campUpd.body.createdAt, camp.body.createdAt, 'PUT набора должен сохранять createdAt');
    assert.equal(campUpd.body.image, upload3.body.url);
    assert.equal((await request('DELETE', `/api/admin/volunteer-campaigns/${camp.body.id}`, null, session)).status, 200);
    assert.equal((await request('GET', '/' + upload3.body.url)).status, 404, 'Плакат удалённого набора должен удаляться с диска');

    const expShort = await request('POST', '/api/admin/explanations', { title: 'Работа', text: 'Коротко' }, session);
    assert.equal(expShort.status, 400);
    const exp = await request('POST', '/api/admin/explanations', { title: 'Тестовая работа!', text: 'Достаточно длинный текст пояснения для проверки кэша.' }, session);
    assert.equal(exp.status, 201);
    assert.equal(exp.body.key, 'тестовая работа');
    assert.equal(exp.body.source, 'manual');
    assert.equal(exp.body.editedBy, 'admin');
    const expDup = await request('POST', '/api/admin/explanations', { title: 'тестовая  работа', text: 'Другой достаточно длинный текст пояснения.' }, session);
    assert.equal(expDup.status, 400);
    const aiCached = await request('POST', '/api/ai/explain', { title: 'Тестовая работа', category: 'Первая работа' });
    assert.equal(aiCached.status, 200);
    assert.equal(aiCached.body.source, 'manual');
    assert.match(aiCached.body.text, /Достаточно длинный текст/);
    const aiNoKey = await request('POST', '/api/ai/explain', { title: 'Совсем другая работа' });
    assert.equal(aiNoKey.status, 503);
    assert.match(aiNoKey.body.error, /не подключён/);
    const aiShort = await request('POST', '/api/ai/explain', { title: 'ab' });
    assert.equal(aiShort.status, 400);
    const expUpd = await request('PUT', `/api/admin/explanations/${exp.body.id}`, { text: 'Обновлённый достаточно длинный текст пояснения от администратора.' }, session);
    assert.equal(expUpd.status, 200);
    assert.equal(expUpd.body.source, 'manual');
    assert.equal(expUpd.body.editedBy, 'admin');
    assert.equal((await request('DELETE', `/api/admin/explanations/${exp.body.id}`, null, session)).status, 200);
    assert.equal((await request('POST', '/api/ai/explain', { title: 'Тестовая работа' })).status, 503);

    /* 6b. Отклики организаций: ссылка на бота, подключение чата, отклики подростков */
    fs.rmSync(path.join(dataDir, 'rate.json'), { force: true });
    const orgSubmit = await request('POST', '/api/submissions', { ...SUBMISSION, title: 'Заявка организации с откликами', telegram: '@TestOrg' });
    assert.equal(orgSubmit.status, 201, 'Заявка с Telegram организации принимается');
    assert.match(orgSubmit.body.replyLink, /^https:\/\/t\.me\/prostartbrsmbot\?start=r_[a-f0-9]{16}$/);
    const orgToken = orgSubmit.body.replyLink.split('start=r_')[1];
    let orgState = await request('GET', '/api/admin/state', null, session);
    const orgSub = orgState.body.submissions.find(x => x.title === 'Заявка организации с откликами');
    assert.ok(orgSub, 'Заявка с Telegram видна в админке');
    assert.equal(orgSub.telegram, 'TestOrg', 'Telegram организации сохраняется без @');
    assert.equal(orgSub.replyToken, orgToken, 'Токен из ссылки совпадает с токеном заявки');
    assert.equal(orgState.body.botUsername, 'prostartbrsmbot', 'Админка получает имя бота для ссылки');
    assert.equal(orgState.body.tgEnabled, false, 'Без TG_TOKEN бот выключен');
    assert.ok(Array.isArray(orgState.body.responses), 'В состоянии админки есть список откликов');

    const respBody = { vacancyId: 'sub-' + orgSub.id, name: 'Иван Подросток', telegram: '@ivan_teen', message: 'Хочу попробовать эту работу, свободен после уроков.', consent: true };
    assert.equal((await request('POST', '/api/responses', respBody)).status, 404, 'На неопубликованную заявку отклик не принимается');
    assert.equal((await request('GET', '/api/public')).body.vacancies.some(v => v.id === 'sub-' + orgSub.id), false);
    const orgApproved = await request('POST', `/api/admin/submissions/${orgSub.id}/decision`, { status: 'approved', checked: true }, session);
    assert.equal(orgApproved.status, 200);
    assert.equal(orgApproved.body.replyToken, orgToken, 'Одобрение не меняет токен подключения бота');
    const pubVac = (await request('GET', '/api/public')).body.vacancies.find(v => v.id === 'sub-' + orgSub.id);
    assert.ok(pubVac, 'Одобренная заявка организации попадает в /api/public');
    assert.equal(pubVac.internal, true);
    assert.equal(pubVac.acceptsResponses, true);
    assert.equal(pubVac.sourceName, 'Заявка организации');
    assert.equal((await request('GET', '/api/public')).body.botUsername, 'prostartbrsmbot', 'Публичный API PHP отдаёт имя бота для ссылок отклика');

    const badRespTg = await request('POST', '/api/responses', { ...respBody, telegram: 'плохой' });
    assert.equal(badRespTg.status, 400);
    assert.match(badRespTg.body.error, /Telegram/);
    const noConsent = await request('POST', '/api/responses', { ...respBody, consent: false });
    assert.equal(noConsent.status, 400);
    assert.match(noConsent.body.error, /согласие/);
    const shortMsg = await request('POST', '/api/responses', { ...respBody, message: 'да' });
    assert.equal(shortMsg.status, 400);
    const shortName = await request('POST', '/api/responses', { ...respBody, name: 'Я' });
    assert.equal(shortName.status, 400);
    const trapResp = await request('POST', '/api/responses', { ...respBody, website: 'http://spam.example' });
    assert.equal(trapResp.status, 201, 'Honeypot-отклик отвечает 201, но не сохраняется');
    assert.equal(trapResp.body.delivered, false);
    let dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.responses.length, 0, 'Отклонённые и honeypot-отклики не сохраняются');

    const resp1 = await request('POST', '/api/responses', respBody);
    assert.equal(resp1.status, 201);
    assert.deepEqual(resp1.body, { ok: true, delivered: false, telegramDelivered: false, emailSent: false }, 'Без подключённого чата и email отклик сохраняется, но не доставляется');
    assert.equal(mailLog().length, 0, 'Пока email организации не задан, письма не отправляются');
    dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.responses.length, 1);
    assert.equal(dbNow.responses[0].submissionId, orgSub.id);
    assert.equal(dbNow.responses[0].name, 'Иван Подросток');
    assert.equal(dbNow.responses[0].telegram, 'ivan_teen', 'Telegram подростка сохраняется без @');
    assert.equal(dbNow.responses[0].message, respBody.message);
    assert.ok(dbNow.responses[0].createdAt && dbNow.responses[0].id);

    /* Подключение чата организации по ссылке t.me/<bot>?start=r_<token> */
    const tgHook = update => request('POST', '/api/tg/webhook', update, {}, { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' });
    const tgMsg = (id, chatId, username, text) => ({ update_id: id, message: { message_id: id, from: { id: chatId, username }, chat: { id: chatId }, text } });
    assert.equal((await tgHook(tgMsg(10, 900, 'test_org', '/start r_' + orgToken))).status, 200);
    dbNow = readFixtureJson('db.json');
    let linkedSub = dbNow.submissions.find(x => x.id === orgSub.id);
    assert.equal(linkedSub.chatId, 900, 'Чат организации привязывается к заявке');
    assert.equal(linkedSub.chatUsername, 'test_org');
    assert.ok(linkedSub.chatLinkedAt, 'Время подключения чата сохраняется');
    assert.notEqual(readFixtureJson('tg-bot.json').moderatorChatId, 900, 'Организация не становится модератором');
    assert.equal(readFixtureJson('tg-bot.json').subscribers.length, 0, 'Чат организации не попадает в подписчики рассылки');
    assert.equal((await tgHook(tgMsg(11, 901, 'other_chat', '/start r_' + orgToken))).status, 200);
    dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.submissions.find(x => x.id === orgSub.id).chatId, 900, 'Другой чат не может перехватить подключение');
    assert.equal((await tgHook(tgMsg(12, 902, 'third_chat', '/start r_0000000000000000'))).status, 200);
    assert.ok(!readFixtureJson('db.json').submissions.some(x => x.chatId === 902), 'Неверный токен не подключает чат');

    /* Лимит откликов: 3 в час с IP */
    assert.equal((await request('POST', '/api/responses', { ...respBody, name: 'Второй отклик', telegram: '@second_teen' })).status, 201);
    assert.equal((await request('POST', '/api/responses', { ...respBody, name: 'Третий отклик', telegram: '@third_teen' })).status, 201);
    const respLimited = await request('POST', '/api/responses', { ...respBody, name: 'Четвёртый отклик', telegram: '@fourth_teen' });
    assert.equal(respLimited.status, 429, 'Четвёртый отклик за час отклоняется');
    assert.match(respLimited.body.error, /Слишком много откликов/);

    /* Email организации: админка задаёт его через /contact, после чего отклики уходят на почту. */
    const badContact = await request('POST', `/api/admin/submissions/${orgSub.id}/contact`, { email: 'плохой' }, session);
    assert.equal(badContact.status, 400, 'Некорректный email в админке отклоняется');
    const contactSet = await request('POST', `/api/admin/submissions/${orgSub.id}/contact`, { email: 'org-php@test.by' }, session);
    assert.equal(contactSet.status, 200);
    assert.equal(contactSet.body.email, 'org-php@test.by');
    orgState = await request('GET', '/api/admin/state', null, session);
    assert.equal(orgState.body.submissions.find(x => x.id === orgSub.id).email, 'org-php@test.by', 'Email организации сохраняется в заявке');
    const publicOrg = (await request('GET', '/api/public')).body.vacancies.find(v => v.id === 'sub-' + orgSub.id);
    assert.ok(publicOrg, 'Опубликованная заявка организации есть в /api/public');
    assert.equal(publicOrg.email, undefined, 'Email организации не утекает в публичный API');

    /* После подключения чата отклик уходит на email (в журнал) и в чат организации; без TG_TOKEN доставка в Telegram не подтверждается */
    fs.rmSync(path.join(dataDir, 'rate.json'), { force: true });
    const respAfterLink = await request('POST', '/api/responses', { ...respBody, name: 'После подключения', telegram: '@linked_teen' });
    assert.equal(respAfterLink.status, 201);
    assert.equal(respAfterLink.body.delivered, true, 'Письмо на email считается доставленным откликом');
    assert.equal(respAfterLink.body.emailSent, true, 'Отклик отправлен на email организации');
    assert.equal(respAfterLink.body.telegramDelivered, false, 'Без TG_TOKEN Telegram-чат не подтверждает доставку');
    const mailsAfterLink = mailLog();
    assert.equal(mailsAfterLink.length, 1, 'Письмо организации записано в журнал отправки');
    assert.equal(mailsAfterLink[0].to, 'org-php@test.by');
    assert.equal(mailsAfterLink[0].from, 'robot-php@prostart.by');
    assert.match(mailsAfterLink[0].subject, /Отклик на вакансию «Заявка организации с откликами»/);
    assert.match(mailsAfterLink[0].text, /@linked_teen/);
    assert.match(mailsAfterLink[0].text, /Хочу попробовать эту работу, свободен после уроков\./);
    dbNow = readFixtureJson('db.json');
    dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.responses.length, 4);
    assert.equal(dbNow.responses[0].name, 'После подключения', 'Новые отклики — в начале списка');
    assert.equal((await tgHook(tgMsg(13, 900, 'test_org', '/responses'))).status, 200, 'Команда /responses обрабатывается');
    assert.equal((await tgHook(tgMsg(14, 123, 'stranger', '/responses'))).status, 200, 'Чужой чат получает подсказку, а не отклики');
    orgState = await request('GET', '/api/admin/state', null, session);
    const linkedState = orgState.body.submissions.find(x => x.id === orgSub.id);
    assert.equal(linkedState.chatId, 900);
    assert.equal(linkedState.chatUsername, 'test_org');
    assert.equal(orgState.body.responses.filter(r => r.submissionId === orgSub.id).length, 4, 'Все отклики видны в админке');

    /* 6c. Отклики через Telegram-бота: /start v_<id> — заявка организации и внешняя вакансия ГСЗ */
    assert.ok(FEED_ITEM, 'В data/vacancies.js должна быть открытая внешняя вакансия для проверки');
    const botChat = 910;
    await tgHook(tgMsg(20, botChat, 'anna_teen', '/start v_sub-' + orgSub.id));
    let botState = readFixtureJson('tg-bot.json');
    let draft = botState.drafts && botState.drafts[String(botChat)];
    assert.ok(draft && draft.step === 'name' && draft.vacancyId === 'sub-' + orgSub.id, 'Deep-link v_sub-… открывает черновик отклика на заявку организации');
    assert.equal(botState.moderatorChatId, null, 'Черновик не превращает подростка в модератора');
    assert.equal(botState.subscribers.length, 0, 'Подросток с черновиком не подписывается на рассылку');
    await tgHook(tgMsg(21, botChat, 'anna_teen', 'Я'));
    assert.equal(readFixtureJson('tg-bot.json').drafts[String(botChat)].step, 'name', 'Слишком короткое имя не пропускается');
    await tgHook(tgMsg(22, botChat, 'anna_teen', 'Анна Тестовая'));
    draft = readFixtureJson('tg-bot.json').drafts[String(botChat)];
    assert.equal(draft.step, 'message', 'PHP-бот берёт @username из профиля Telegram и пропускает шаг username');
    assert.equal(draft.telegram, 'anna_teen', 'username из профиля сохраняется в черновике');
    await tgHook(tgMsg(23, botChat, 'anna_teen', 'ок'));
    assert.equal(readFixtureJson('tg-bot.json').drafts[String(botChat)].step, 'message', 'Слишком короткое сообщение не пропускается');
    await tgHook(tgMsg(25, botChat, 'anna_teen', 'Хочу попробовать, свободна после уроков.'));
    assert.equal(readFixtureJson('tg-bot.json').drafts[String(botChat)].step, 'confirm');
    assert.equal(readFixtureJson('db.json').responses.length, 4, 'До подтверждения «да» отклик не сохраняется');
    const mailsBeforeBotOrg = mailLog().length;
    await tgHook(tgMsg(26, botChat, 'anna_teen', 'да'));
    botState = readFixtureJson('tg-bot.json');
    assert.ok(!botState.drafts[String(botChat)], 'После отправки черновик удаляется');
    assert.equal(botState.moderatorChatId, null);
    dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.responses.length, 5, 'Отклик через бота сохраняется в db.responses');
    const botOrg = dbNow.responses[0];
    assert.equal(botOrg.submissionId, orgSub.id);
    assert.equal(botOrg.vacancyId, 'sub-' + orgSub.id);
    assert.equal(botOrg.vacancyTitle, orgSub.title);
    assert.equal(botOrg.employer, 'Тестовая организация');
    assert.equal(botOrg.city, 'Гомель');
    assert.equal(botOrg.kind, 'org');
    assert.equal(botOrg.channel, 'telegram-bot');
    assert.equal(botOrg.sourceName, 'Заявка организации');
    assert.equal(botOrg.name, 'Анна Тестовая');
    assert.equal(botOrg.telegram, 'anna_teen', 'username сохраняется без @');
    assert.equal(botOrg.message, 'Хочу попробовать, свободна после уроков.');
    assert.equal(botOrg.consent, true);
    assert.ok(botOrg.id && botOrg.createdAt);
    const botOrgMails = mailLog();
    assert.equal(botOrgMails.length, mailsBeforeBotOrg + 1, 'Отклик из PHP-бота дополнительно отправлен на email организации');
    assert.equal(botOrgMails.at(-1).to, 'org-php@test.by');
    assert.match(botOrgMails.at(-1).text, /@anna_teen/);
    assert.match(botOrgMails.at(-1).subject, /Заявка организации с откликами/);

    /* Внешняя вакансия ГСЗ: отклик сохраняется для куратора/модератора со ссылкой на первоисточник. */
    const gszChat = 911, gszArg = 'v_' + FEED_ITEM.id;
    assert.ok(gszArg.length <= 64, 'start-параметр v_<id> укладывается в лимит Telegram');
    await tgHook(tgMsg(30, gszChat, 'boris_teen', '/start ' + gszArg));
    draft = readFixtureJson('tg-bot.json').drafts[String(gszChat)];
    assert.ok(draft && draft.step === 'name' && draft.vacancyId === FEED_ITEM.id && draft.kind === 'external', 'Deep-link v_<gsz-id> открывает черновик отклика на внешнюю вакансию');
    await tgHook(tgMsg(31, gszChat, 'boris_teen', 'Борис Подросток'));
    draft = readFixtureJson('tg-bot.json').drafts[String(gszChat)];
    assert.equal(draft && draft.step, 'message', 'Для внешней вакансии @username берётся из профиля автоматически');
    assert.equal(draft && draft.telegram, 'boris_teen', 'username из профиля сохраняется в черновике');
    await tgHook(tgMsg(33, gszChat, 'boris_teen', 'Интересно попробовать, готов к обучению.'));
    assert.equal(readFixtureJson('db.json').responses.length, 5, 'Черновик ГСЗ не сохраняется до подтверждения');
    const mailsBeforeGsz = mailLog().length;
    await tgHook(tgMsg(34, gszChat, 'boris_teen', 'да'));
    assert.ok(!readFixtureJson('tg-bot.json').drafts[String(gszChat)]);
    dbNow = readFixtureJson('db.json');
    assert.equal(dbNow.responses.length, 6);
    const botGszMails = mailLog();
    assert.equal(botGszMails.length, mailsBeforeGsz + 1, 'Письмо работодателю внешней вакансии отправлено на contactEmail из фида');
    assert.equal(botGszMails.at(-1).to, 'gsz-emp@example.by');
    assert.match(botGszMails.at(-1).subject, /внешняя вакансия/);
    assert.match(botGszMails.at(-1).text, /@boris_teen/);
    const botGsz = dbNow.responses[0];
    assert.equal(botGsz.kind, 'external');
    assert.equal(botGsz.submissionId, '');
    assert.equal(botGsz.vacancyId, FEED_ITEM.id);
    assert.equal(botGsz.vacancyTitle, FEED_ITEM.title);
    assert.equal(botGsz.employer, FEED_ITEM.employer);
    assert.equal(botGsz.city, FEED_ITEM.city);
    assert.equal(botGsz.sourceName, FEED_ITEM.sourceName);
    assert.equal(botGsz.sourceUrl, FEED_ITEM.sourceUrl);
    assert.equal(botGsz.gszUrl, FEED_ITEM.gszUrl || '');
    assert.equal(botGsz.channel, 'telegram-bot');
    assert.equal(botGsz.telegram, 'boris_teen');
    assert.equal(botGsz.name, 'Борис Подросток');
    assert.equal(botGsz.message, 'Интересно попробовать, готов к обучению.');
    orgState = await request('GET', '/api/admin/state', null, session);
    assert.equal(orgState.body.responses.filter(r => r.vacancyId === FEED_ITEM.id && !r.submissionId).length, 1, 'Отклик на внешнюю вакансию виден в админке');

    /* /cancel, неизвестная вакансия и «нет» на подтверждении не сохраняют отклик. */
    await tgHook(tgMsg(40, 912, 'olga_teen', '/start ' + gszArg));
    await tgHook(tgMsg(41, 912, 'olga_teen', '/cancel'));
    assert.ok(!readFixtureJson('tg-bot.json').drafts['912'], '/cancel удаляет черновик');
    await tgHook(tgMsg(42, 912, 'olga_teen', '/start v_zzz-unknown'));
    assert.ok(!readFixtureJson('tg-bot.json').drafts['912'], 'Неизвестная вакансия не открывает черновик');
    await tgHook(tgMsg(43, 912, 'olga_teen', '/start v_sub-' + orgSub.id));
    await tgHook(tgMsg(44, 912, 'olga_teen', 'Ольга Тестовая'));
    await tgHook(tgMsg(46, 912, 'olga_teen', 'Сообщение для отмены на подтверждении.'));
    await tgHook(tgMsg(47, 912, 'olga_teen', 'нет'));
    assert.ok(!readFixtureJson('tg-bot.json').drafts['912'], '«нет» на подтверждении удаляет черновик');
    /* Профиль без @username: бот просит username вручную. */
    await tgHook(tgMsg(48, 913, undefined, '/start ' + gszArg));
    await tgHook(tgMsg(49, 913, undefined, 'Ручной Подросток'));
    draft = readFixtureJson('tg-bot.json').drafts['913'];
    assert.equal(draft && draft.step, 'telegram', 'Без @username в профиле бот просит username вручную');
    await tgHook(tgMsg(50, 913, undefined, 'плохой'));
    assert.equal(readFixtureJson('tg-bot.json').drafts['913'].step, 'telegram', 'Некорректный username не пропускается');
    await tgHook(tgMsg(51, 913, undefined, '@manual_teen'));
    draft = readFixtureJson('tg-bot.json').drafts['913'];
    assert.equal(draft.step, 'message');
    assert.equal(draft.telegram, 'manual_teen', 'Ручной username сохраняется без @');
    await tgHook(tgMsg(52, 913, undefined, '/cancel'));
    assert.ok(!readFixtureJson('tg-bot.json').drafts['913']);
    assert.equal(readFixtureJson('db.json').responses.length, 6, 'Отменённые черновики не попадают в db.responses');

    /* 7. Обязательная смена пароля и смена пароля (другие сессии закрываются) */
    const users = readFixtureJson('users.json');
    users[0].mustChange = true;
    fs.writeFileSync(path.join(dataDir, 'users.json'), JSON.stringify(users));
    const meMust = await request('GET', '/api/admin/me', null, session);
    assert.equal(meMust.body.mustChange, true);
    const blocked = await request('GET', '/api/admin/state', null, session);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'must_change');
    const pwWrong = await request('POST', '/api/admin/password', { current: 'WrongPass123', next: 'NewPassword12345' }, session);
    assert.equal(pwWrong.status, 400);
    assert.equal(pwWrong.body.error, 'Текущий пароль неверен');
    const pwWeak = await request('POST', '/api/admin/password', { current: 'AdminPass12345', next: 'short' }, session);
    assert.equal(pwWeak.status, 400);
    const pwSame = await request('POST', '/api/admin/password', { current: 'AdminPass12345', next: 'AdminPass12345' }, session);
    assert.equal(pwSame.status, 400);
    const pwOk = await request('POST', '/api/admin/password', { current: 'AdminPass12345', next: 'NewPassword12345' }, session);
    assert.equal(pwOk.status, 200);
    assert.match(readFixtureJson('users.json')[0].hash, /^\$(2y|argon2)/, 'Новый хэш должен быть в формате password_hash()');
    assert.equal(readFixtureJson('users.json')[0].mustChange, false);
    assert.equal((await request('GET', '/api/admin/me', null, session0)).status, 401, 'Остальные сессии должны закрываться после смены пароля');
    assert.equal((await request('GET', '/api/admin/state', null, session)).status, 200, 'Текущая сессия остаётся активной');
    assert.equal((await request('POST', '/api/admin/login', { login: 'admin', password: 'AdminPass12345' })).status, 401);
    const loginNew = await request('POST', '/api/admin/login', { login: 'admin', password: 'NewPassword12345' });
    assert.equal(loginNew.status, 200);
    const sessionNew = { cookie: loginNew.headers['set-cookie'][0].split(';')[0], csrf: loginNew.body.csrf };
    const logout = await request('POST', '/api/admin/logout', {}, sessionNew);
    assert.equal(logout.status, 200);
    assert.match(logout.headers['set-cookie'][0], /Max-Age=0/);
    assert.equal((await request('GET', '/api/admin/me', null, sessionNew)).status, 401);

    /* 8. Telegram webhook (без реальной отправки в Telegram: TG_TOKEN пустой) */
    const hookNoSecret = await request('POST', '/api/tg/webhook', { update_id: 1 });
    assert.equal(hookNoSecret.status, 403);
    const hookBadSecret = await request('POST', '/api/tg/webhook', { update_id: 1 }, {}, { 'X-Telegram-Bot-Api-Secret-Token': 'wrong' });
    assert.equal(hookBadSecret.status, 403);
    const hook = (update) => request('POST', '/api/tg/webhook', update, {}, { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' });
    const msg = (id, chatId, username, text) => ({ update_id: id, message: { message_id: id, from: { id: chatId, username }, chat: { id: chatId }, text } });
    assert.equal((await hook(msg(1, 555, 'tester', '/start'))).status, 200);
    assert.equal((await hook(msg(2, 555, 'tester', '/start'))).status, 200);
    let tgState = readFixtureJson('tg-bot.json');
    assert.equal(tgState.subscribers.length, 1, 'Повторный /start не должен дублировать подписчика');
    assert.equal(tgState.subscribers[0].chatId, 555);
    assert.equal(tgState.subscribers[0].username, 'tester');
    assert.equal((await hook(msg(3, 777, 'moderator', '/start'))).status, 200);
    tgState = readFixtureJson('tg-bot.json');
    assert.equal(tgState.moderatorChatId, 777, 'Модератор из TG_MODERATOR_USERNAME должен привязываться');
    assert.equal((await hook(msg(5, 777, 'moderator', '/responses'))).status, 200, 'Модератор получает последние отклики, включая внешние вакансии');
    assert.equal((await hook(msg(6, 555, 'tester', '/responses'))).status, 200, 'Чат без привязанных вакансий получает подсказку');
    const draftsNow = readFixtureJson('tg-bot.json').drafts;
    assert.ok(draftsNow && typeof draftsNow === 'object' && !Array.isArray(draftsNow), 'Черновики в tg-bot.json хранятся объектом');
    assert.equal((await hook(msg(4, 555, 'tester', '/stop'))).status, 200);
    assert.equal(readFixtureJson('tg-bot.json').subscribers.length, 0);
    assert.equal((await request('GET', '/api/tg/webhook')).status, 404);

    /* 9. Лимиты запросов: 5 заявок в час с одного IP */
    fs.rmSync(path.join(dataDir, 'rate.json'), { force: true });
    for (let i = 0; i < 5; i++) {
      const r = await request('POST', '/api/submissions', { ...SUBMISSION, title: SUBMISSION.title + ' ' + i });
      assert.equal(r.status, 201, `Заявка №${i + 1} должна приниматься`);
    }
    const limited = await request('POST', '/api/submissions', SUBMISSION);
    assert.equal(limited.status, 429);
    assert.match(limited.body.error, /Слишком много заявок/);
    assert.ok(fs.existsSync(path.join(dataDir, 'rate.json')), 'Лимиты должны храниться в server-data/rate.json');

    /* 10. CLI: смена пароля из командной строки */
    const cli = phpRun(['api/cli/set-password.php', 'admin', '--password=CliPassword12345'], { cwd: FIXTURE });
    assert.equal(cli.status, 0, 'CLI set-password завершился с ошибкой: ' + cli.stderr);
    assert.match(cli.stdout, /Пароль для «admin» изменён/);
    const loginCli = await request('POST', '/api/admin/login', { login: 'admin', password: 'CliPassword12345' });
    assert.equal(loginCli.status, 200, 'Пароль, заданный через CLI, должен работать');

    /* 11. В логе PHP не должно быть предупреждений/фаталов */
    assert.doesNotMatch(serverOutput, /PHP (Warning|Fatal error|Parse error|Deprecated)/, 'В логе PHP есть предупреждения:\n' + serverOutput);

    console.log('PASS: PHP-бэкенд — статика, API, админка, загрузки, пароли, Telegram webhook, лимиты, CLI');
  } catch (error) {
    if (serverOutput) console.error('--- PHP server log ---\n' + serverOutput);
    throw error;
  } finally {
    await stopServer();
    fs.rmSync(FIXTURE, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
