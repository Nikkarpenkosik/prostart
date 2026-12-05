'use strict';
/* ПРОСТАРТ — сервер сайта и админ-панели. Только встроенные модули Node.js (18+).
   Запуск: node server.js   →   сайт http://127.0.0.1:3000/   админка http://127.0.0.1:3000/admin/ */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const { hashPassword, verifyPassword, loadUsers, saveUsers, passwordProblem, DATA_DIR } = require('./auth');

const ROOT = __dirname;
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';   // включить при работе по HTTPS
const TRUST_PROXY = process.env.TRUST_PROXY === '1';       // только если сервер стоит за своим reverse proxy

const CATEGORIES = ['Первая работа', 'Стажировки', 'Подработка', 'IT и цифровые профессии', 'Работа без опыта', 'Студенческие отряды', 'Волонтёрство'];
const SESSION_IDLE_MS = 2 * 60 * 60 * 1000, SESSION_MAX_MS = 12 * 60 * 60 * 1000;
const MAX_JSON = 100 * 1024, MAX_UPLOAD_JSON = 6 * 1024 * 1024, MAX_IMAGE = 4 * 1024 * 1024;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ---------- база (JSON-файл) ---------- */
function writeJson(file, obj) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 2)); fs.renameSync(tmp, file); }
function loadDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { /* первый запуск */ }
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'seed-content.js'), 'utf8'), sandbox, { timeout: 1000 });
  const seed = sandbox.window.SEED_CONTENT || { gallery: [], volunteers: [] };
  const db = { gallery: seed.gallery, volunteers: seed.volunteers, submissions: [] };
  writeJson(DB_FILE, db);
  return db;
}
const db = loadDb();
const save = () => writeJson(DB_FILE, db);
const newId = () => crypto.randomBytes(8).toString('hex');

/* ---------- первый запуск: создаём администратора со случайным паролем ---------- */
(function ensureAdmin() {
  const users = loadUsers();
  if (users.length) return;
  const pw = crypto.randomBytes(9).toString('base64').replace(/[+/=]/g, 'x') + '7';
  users.push({ login: 'admin', hash: hashPassword(pw), mustChange: true, createdAt: new Date().toISOString() });
  saveUsers(users);
  console.log('\n==================================================');
  console.log(' Создан администратор (показывается один раз):');
  console.log('   логин:  admin');
  console.log('   пароль: ' + pw);
  console.log(' При первом входе пароль нужно сменить.');
  console.log('==================================================\n');
})();

/* ---------- утилиты ---------- */
const clientIp = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
function readJsonBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Слишком большой запрос')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new HttpError(400, 'Некорректный JSON')); } });
    req.on('error', reject);
  });
}
const clean = (v, max, { required = false, label = 'Поле', multiline = false } = {}) => {
  let s = typeof v === 'string' ? v : (v == null ? '' : String(v));
  s = multiline ? s.replace(/\r\n/g, '\n').replace(/[^\S\n]+/g, ' ').trim() : s.replace(/\s+/g, ' ').trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) throw new HttpError(400, `${label}: недопустимые символы`);
  if (required && !s) throw new HttpError(400, `${label}: обязательное поле`);
  if (s.length > max) throw new HttpError(400, `${label}: не длиннее ${max} символов`);
  return s;
};
const cleanUrl = (v, label) => {
  const s = clean(v, 300, { label });
  if (!s) return '';
  let u; try { u = new URL(s); } catch { throw new HttpError(400, `${label}: некорректная ссылка`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new HttpError(400, `${label}: ссылка должна начинаться с http:// или https://`);
  return u.href;
};

/* ---------- лимиты ---------- */
const hits = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  return false;
}
function hit(key, windowMs) { const now = Date.now(); const arr = (hits.get(key) || []).filter(t => now - t < windowMs); arr.push(now); hits.set(key, arr); }
setInterval(() => { const now = Date.now(); for (const [k, arr] of hits) { if (!arr.some(t => now - t < 3600e3)) hits.delete(k); } for (const [t, s] of sessions) if (expired(s)) sessions.delete(t); }, 10 * 60e3).unref();

/* ---------- сессии ---------- */
const sessions = new Map();
const expired = s => Date.now() - s.last > SESSION_IDLE_MS || Date.now() - s.created > SESSION_MAX_MS;
function parseCookies(req) {
  const out = {}; for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } return out;
}
const cookieStr = (token, maxAge) => `ps_sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${COOKIE_SECURE ? '; Secure' : ''}`;
function getSession(req) {
  const token = parseCookies(req).ps_sid; const s = token && sessions.get(token);
  if (!s) return null;
  if (expired(s)) { sessions.delete(token); return null; }
  s.last = Date.now(); s.token = token; return s;
}
const DUMMY_HASH = hashPassword('dummy-password-for-timing');

/* ---------- загрузка изображений ---------- */
function detectImage(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}
function saveImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Нужна фотография в формате JPG, PNG или WebP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE) throw new HttpError(413, 'Фото больше 4 МБ');
  const ext = detectImage(buf);
  if (!ext) throw new HttpError(400, 'Файл не похож на изображение');
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return 'uploads/' + name;
}
const IMG_URL = /^(uploads|assets\/squads)\/[A-Za-z0-9._-]+$/;
function checkImageUrl(url, label) {
  const s = clean(url, 200, { required: true, label });
  if (!IMG_URL.test(s) || !fs.existsSync(path.join(ROOT, s))) throw new HttpError(400, `${label}: фото не найдено, загрузи его заново`);
  return s;
}
function usedImages() {
  const set = new Set(); db.gallery.forEach(g => set.add(g.image)); db.volunteers.forEach(v => (v.photos || []).forEach(p => set.add(p))); return set;
}
function dropUnused(urls) {
  const used = usedImages();
  for (const u of urls) if (u && u.startsWith('uploads/') && !used.has(u)) fs.rm(path.join(ROOT, u), { force: true }, () => {});
}

/* ---------- публичные данные ---------- */
function publicVacancy(s) {
  const isVac = s.offerType === 'vacancy';
  return {
    id: 'sub-' + s.id, title: s.title, employer: s.employer, city: s.city, category: s.sphere || s.catalogCategory, catalogCategory: s.catalogCategory,
    pay: s.pay, schedule: s.schedule || 'График уточняется', short: s.description.length > 140 ? s.description.slice(0, 137) + '…' : s.description,
    description: s.description, tag: isVac ? 'Вакансия' : 'Программа', gszUrl: s.gszUrl || '', requirements: [], ageLabel: 'Возрастные условия уточняются у организатора', detachment: false
  };
}
const publicPayload = () => ({ gallery: db.gallery, volunteers: db.volunteers, vacancies: db.submissions.filter(s => s.status === 'approved').map(publicVacancy) });

/* ---------- API ---------- */
function sameOrigin(req) { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } }

function validateSubmission(b) {
  if (b.website) return null; // ловушка для ботов — молча игнорируем
  const offerType = b.offerType === 'opportunity' ? 'opportunity' : 'vacancy';
  const catalogCategory = clean(b.catalogCategory, 60, { required: true, label: 'Категория' });
  if (!CATEGORIES.includes(catalogCategory)) throw new HttpError(400, 'Категория: выбери значение из списка');
  const gszUrl = cleanUrl(b.gszUrl, 'Ссылка на запись ГСЗ');
  if (offerType === 'vacancy') {
    if (!gszUrl) throw new HttpError(400, 'Для обычной вакансии нужна ссылка на запись в банке вакансий ГСЗ');
    if (new URL(gszUrl).hostname !== 'gsz.gov.by' || new URL(gszUrl).protocol !== 'https:') throw new HttpError(400, 'Ссылка должна вести на https://gsz.gov.by/…');
  }
  return {
    id: newId(), status: 'pending', createdAt: new Date().toISOString(), offerType, catalogCategory, gszUrl,
    title: clean(b.title, 100, { required: true, label: 'Название' }), employer: clean(b.employer, 100, { required: true, label: 'Организация' }),
    city: clean(b.city, 60, { required: true, label: 'Город' }), sphere: clean(b.sphere, 60, { label: 'Сфера' }),
    pay: clean(b.pay, 80, { required: true, label: 'Оплата / условия' }), schedule: clean(b.schedule, 80, { label: 'График' }),
    description: clean(b.description, 1200, { required: true, label: 'Описание', multiline: true })
  };
}
function validateGallery(b, existing) {
  const image = b.image ? checkImageUrl(b.image, 'Фото') : (existing && existing.image);
  if (!image) throw new HttpError(400, 'Фото: обязательное поле');
  return {
    id: existing ? existing.id : newId(), image,
    kind: clean(b.kind, 60, { required: true, label: 'Тип отряда' }), name: clean(b.name, 80, { required: true, label: 'Название отряда' }),
    school: clean(b.school, 120, { required: true, label: 'Учреждение образования' }), city: clean(b.city, 60, { required: true, label: 'Город' })
  };
}
function validateSquad(b, existing) {
  const actionsIn = Array.isArray(b.actions) ? b.actions : [];
  if (actionsIn.length > 8) throw new HttpError(400, 'Акций не больше 8');
  const photosIn = Array.isArray(b.photos) ? b.photos : [];
  if (photosIn.length > 8) throw new HttpError(400, 'Фотографий не больше 8');
  const countRaw = b.count === '' || b.count == null ? 0 : Number(b.count);
  if (!Number.isInteger(countRaw) || countRaw < 0 || countRaw > 100000) throw new HttpError(400, 'Число волонтёров: целое число от 0');
  return {
    id: existing ? existing.id : newId(),
    abbr: clean(b.abbr, 12, { required: true, label: 'Аббревиатура' }), city: clean(b.city, 60, { required: true, label: 'Город' }),
    title: clean(b.title, 120, { required: true, label: 'Название отряда' }), school: clean(b.school, 120, { required: true, label: 'Учреждение образования' }),
    count: countRaw, description: clean(b.description, 600, { label: 'Описание', multiline: true }),
    actions: actionsIn.map((a, i) => {
      const o = { tag: clean(a.tag, 40, { label: `Акция ${i + 1}: метка` }), title: clean(a.title, 120, { required: true, label: `Акция ${i + 1}: название` }), text: clean(a.text, 300, { label: `Акция ${i + 1}: описание` }) };
      const link = cleanUrl(a.link, `Акция ${i + 1}: ссылка`); if (link) { o.link = link; o.linkText = clean(a.linkText, 60, { label: `Акция ${i + 1}: текст ссылки` }) || 'Источник ↗'; }
      return o;
    }),
    photos: photosIn.map(p => checkImageUrl(p, 'Фото'))
  };
}
function move(list, id, dir) {
  const i = list.findIndex(x => x.id === id); if (i < 0) throw new HttpError(404, 'Не найдено');
  const j = dir === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}

async function handleApi(req, res, url) {
  const route = url.pathname, method = req.method;
  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) throw new HttpError(403, 'Запрос с чужого сайта отклонён');

  if (route === '/api/public' && method === 'GET') return send(res, 200, publicPayload());

  if (route === '/api/submissions' && method === 'POST') {
    const ip = clientIp(req);
    if (rateLimited('sub:' + ip, 5, 3600e3)) throw new HttpError(429, 'Слишком много заявок. Попробуй позже.');
    const item = validateSubmission(await readJsonBody(req, MAX_JSON));
    if (item) { hit('sub:' + ip, 3600e3); db.submissions.unshift(item); if (db.submissions.length > 2000) db.submissions.length = 2000; save(); }
    return send(res, 201, { ok: true });
  }

  /* --- вход --- */
  if (route === '/api/admin/login' && method === 'POST') {
    const ip = clientIp(req), b = await readJsonBody(req, MAX_JSON);
    const login = clean(b.login, 40).toLowerCase();
    if (rateLimited('login:' + ip, 8, 15 * 60e3) || rateLimited('login:u:' + login, 8, 15 * 60e3)) throw new HttpError(429, 'Слишком много попыток входа. Подожди 15 минут.');
    const user = loadUsers().find(u => u.login === login);
    const ok = verifyPassword(String(b.password || ''), user ? user.hash : DUMMY_HASH) && !!user;
    if (!ok) { hit('login:' + ip, 15 * 60e3); hit('login:u:' + login, 15 * 60e3); console.warn(`[вход] неудачная попытка: ${login || '(пусто)'} с ${ip}`); throw new HttpError(401, 'Неверный логин или пароль'); }
    const token = crypto.randomBytes(32).toString('hex'), csrf = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { login: user.login, csrf, created: Date.now(), last: Date.now() });
    console.log(`[вход] ${user.login}`);
    return send(res, 200, { login: user.login, csrf, mustChange: !!user.mustChange }, { 'Set-Cookie': cookieStr(token, SESSION_MAX_MS / 1000) });
  }

  /* --- всё ниже только для вошедших --- */
  if (route.startsWith('/api/admin/')) {
    const s = getSession(req);
    if (route === '/api/admin/me' && method === 'GET') {
      if (!s) throw new HttpError(401, 'Нужен вход');
      const u = loadUsers().find(x => x.login === s.login);
      return send(res, 200, { login: s.login, csrf: s.csrf, mustChange: !!(u && u.mustChange) });
    }
    if (!s) throw new HttpError(401, 'Нужен вход');
    if (method !== 'GET' && req.headers['x-csrf-token'] !== s.csrf) throw new HttpError(403, 'Сессия устарела, обнови страницу');
    if (route === '/api/admin/logout' && method === 'POST') { sessions.delete(s.token); return send(res, 200, { ok: true }, { 'Set-Cookie': cookieStr('', 0) }); }

    if (route === '/api/admin/password' && method === 'POST') {
      const b = await readJsonBody(req, MAX_JSON); const users = loadUsers(); const u = users.find(x => x.login === s.login);
      if (rateLimited('pw:' + s.login, 5, 15 * 60e3)) throw new HttpError(429, 'Слишком много попыток');
      if (!u || !verifyPassword(String(b.current || ''), u.hash)) { hit('pw:' + s.login, 15 * 60e3); throw new HttpError(400, 'Текущий пароль неверен'); }
      const problem = passwordProblem(b.next); if (problem) throw new HttpError(400, problem);
      if (b.next === b.current) throw new HttpError(400, 'Новый пароль должен отличаться от текущего');
      u.hash = hashPassword(b.next); u.mustChange = false; saveUsers(users);
      for (const [t, x] of sessions) if (x.login === s.login && t !== s.token) sessions.delete(t); // остальные сессии закрываем
      return send(res, 200, { ok: true });
    }
    const users = loadUsers(); const me = users.find(x => x.login === s.login);
    if (me && me.mustChange) throw new HttpError(403, 'Сначала смени пароль', 'must_change');

    if (route === '/api/admin/state' && method === 'GET') return send(res, 200, { gallery: db.gallery, volunteers: db.volunteers, submissions: db.submissions, categories: CATEGORIES });
    if (route === '/api/admin/upload' && method === 'POST') {
      const b = await readJsonBody(req, MAX_UPLOAD_JSON); return send(res, 201, { url: saveImage(b.dataUrl) });
    }

    let m;
    if (route === '/api/admin/gallery' && method === 'POST') { const item = validateGallery(await readJsonBody(req, MAX_JSON)); db.gallery.push(item); save(); return send(res, 201, item); }
    if ((m = /^\/api\/admin\/gallery\/([a-z0-9]+)$/.exec(route))) {
      const i = db.gallery.findIndex(x => x.id === m[1]); if (i < 0) throw new HttpError(404, 'Не найдено');
      if (method === 'PUT') { const old = db.gallery[i]; db.gallery[i] = validateGallery(await readJsonBody(req, MAX_JSON), old); save(); dropUnused([old.image]); return send(res, 200, db.gallery[i]); }
      if (method === 'DELETE') { const [old] = db.gallery.splice(i, 1); save(); dropUnused([old.image]); return send(res, 200, { ok: true }); }
    }
    if ((m = /^\/api\/admin\/gallery\/([a-z0-9]+)\/move$/.exec(route)) && method === 'POST') { move(db.gallery, m[1], (await readJsonBody(req, MAX_JSON)).dir); save(); return send(res, 200, { ok: true }); }

    if (route === '/api/admin/volunteers' && method === 'POST') { const item = validateSquad(await readJsonBody(req, MAX_JSON)); db.volunteers.push(item); save(); return send(res, 201, item); }
    if ((m = /^\/api\/admin\/volunteers\/([a-z0-9]+)$/.exec(route))) {
      const i = db.volunteers.findIndex(x => x.id === m[1]); if (i < 0) throw new HttpError(404, 'Не найдено');
      if (method === 'PUT') { const old = db.volunteers[i]; db.volunteers[i] = validateSquad(await readJsonBody(req, MAX_JSON), old); save(); dropUnused(old.photos || []); return send(res, 200, db.volunteers[i]); }
      if (method === 'DELETE') { const [old] = db.volunteers.splice(i, 1); save(); dropUnused(old.photos || []); return send(res, 200, { ok: true }); }
    }
    if ((m = /^\/api\/admin\/volunteers\/([a-z0-9]+)\/move$/.exec(route)) && method === 'POST') { move(db.volunteers, m[1], (await readJsonBody(req, MAX_JSON)).dir); save(); return send(res, 200, { ok: true }); }

    if ((m = /^\/api\/admin\/submissions\/([a-z0-9]+)$/.exec(route)) && method === 'DELETE') {
      const i = db.submissions.findIndex(x => x.id === m[1]); if (i < 0) throw new HttpError(404, 'Не найдено'); db.submissions.splice(i, 1); save(); return send(res, 200, { ok: true });
    }
    if ((m = /^\/api\/admin\/submissions\/([a-z0-9]+)\/decision$/.exec(route)) && method === 'POST') {
      const sub = db.submissions.find(x => x.id === m[1]); if (!sub) throw new HttpError(404, 'Не найдено');
      const b = await readJsonBody(req, MAX_JSON);
      if (!['approved', 'rejected', 'pending'].includes(b.status)) throw new HttpError(400, 'Некорректный статус');
      if (b.status === 'approved' && sub.offerType === 'vacancy' && b.checked !== true) throw new HttpError(400, 'Подтверди, что сверил вакансию с записью в банке вакансий ГСЗ');
      sub.status = b.status; sub.note = clean(b.note, 300, { label: 'Комментарий' }); sub.reviewedBy = s.login; sub.reviewedAt = new Date().toISOString(); sub.checked = b.status === 'approved' ? !!b.checked : false;
      save(); return send(res, 200, sub);
    }
  }
  throw new HttpError(404, 'Не найдено');
}

/* ---------- статические файлы ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const PUBLIC_TOP = new Set(['index.html', 'styles.css', 'app.js', 'demo-backend.js', 'data', 'assets', 'uploads', 'admin']);
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/admin') { res.writeHead(301, { Location: '/admin/' }); return res.end(); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  const top = path.relative(ROOT, file).split(path.sep)[0];
  if (!file.startsWith(ROOT + path.sep) || !PUBLIC_TOP.has(top)) return send(res, 404, 'Не найдено');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Не найдено');
    const ext = path.extname(file).toLowerCase(); const isUpload = top === 'uploads';
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size,
      'Cache-Control': isUpload ? 'public, max-age=604800, immutable' : (['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=86400') };
    if (top === 'admin') headers['Cache-Control'] = 'no-store';
    if (ext === '.pdf') headers['Content-Disposition'] = 'inline';
    res.writeHead(200, headers); if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'self'";
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('Content-Security-Policy', CSP);
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Метод не поддерживается');
    serveStatic(req, res, url);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, code: e.code });
    console.error(e); send(res, 500, { error: 'Внутренняя ошибка сервера' });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`ПРОСТАРТ запущен:  сайт  http://${HOST}:${PORT}/   админка  http://${HOST}:${PORT}/admin/`);
});
