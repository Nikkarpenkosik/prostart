/* ДЕМО-РЕЖИМ для статического хостинга (GitHub Pages, Live Server).
   Если настоящего сервера нет (запрос к api/… даёт не-JSON ответ или сеть недоступна), этот файл
   подменяет API: данные хранятся в localStorage браузера. С настоящим сервером (node server.js или PHP api/index.php)
   файл ничего не делает. Это НЕ защита: пароль демо-входа виден в коде. */
(() => {
  'use strict';
  const KEY = 'prostartDemoDb', SKEY = 'prostartDemoSession', DEMO_LOGIN = 'admin', DEMO_PASS = 'demo12345';
  const CATS = ['Первая работа', 'Стажировки', 'Подработка', 'IT и цифровые профессии', 'Работа без опыта', 'Студенческие отряды', 'Волонтёрство'];
  const realFetch = window.fetch.bind(window);
  let active = false, db = null;

  const fail = (status, message) => Object.assign(new Error(message), { status });
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const replyToken = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const clone = x => JSON.parse(JSON.stringify(x));
  function seed() { const s = window.SEED_CONTENT || { gallery: [], volunteers: [] }; return { gallery: clone(s.gallery), volunteers: clone(s.volunteers), documents: clone(s.documents || []), explanations: [], submissions: [], responses: [] }; }
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.gallery && d.volunteers && d.submissions) { if (!d.documents) d.documents = clone((window.SEED_CONTENT || {}).documents || []); if (!d.explanations) d.explanations = []; if (!d.responses) d.responses = []; for (const s of d.submissions) if (s && !s.replyToken) s.replyToken = replyToken(); return d; } } catch { /* пусто */ } return seed(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { throw fail(507, 'Память браузера заполнена. Нажми «Сбросить демо» вверху.'); } }
  const str = (v, max, label, req) => { const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); if (req && !s) throw fail(400, `${label}: обязательное поле`); if (s.length > max) throw fail(400, `${label}: не длиннее ${max} символов`); return s; };
  const validEmail = s => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s);
  const url = (v, label) => { const s = str(v, 300, label); if (!s) return ''; try { const u = new URL(s); if (!/^https?:$/.test(u.protocol)) throw 0; return u.href; } catch { throw fail(400, `${label}: некорректная ссылка`); } };
  const aiKey = t => String(t).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const authed = () => sessionStorage.getItem(SKEY) === '1';

  function shrink(dataUrl, max = 900, q = 0.72) {
    return new Promise((resolve, reject) => {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl || '')) return reject(fail(400, 'Нужна фотография в формате JPG, PNG или WebP'));
      const img = new Image(); img.onerror = () => reject(fail(400, 'Не удалось открыть изображение'));
      img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', q)); };
      img.src = dataUrl;
    });
  }
  const pubVacancy = s => ({ id: 'sub-' + s.id, title: s.title, employer: s.employer, city: s.city, category: s.sphere || s.catalogCategory, catalogCategory: s.catalogCategory, pay: s.pay, schedule: s.schedule || 'График уточняется',
    short: s.description.length > 140 ? s.description.slice(0, 137) + '…' : s.description, description: s.description, tag: s.offerType === 'vacancy' ? 'Вакансия' : 'Программа', gszUrl: s.gszUrl || '', requirements: [], ageLabel: 'Возрастные условия уточняются у организатора', detachment: false, internal: true, acceptsResponses: true, sourceName: 'Заявка организации', email: s.email || '' });
  const DEMO_BOT = 'prostartbrsmbot';
  const botLink = s => s && s.replyToken ? `https://t.me/${DEMO_BOT}?start=r_${s.replyToken}` : '';
  const move = (list, id, dir) => { const i = list.findIndex(x => x.id === id); if (i < 0) throw fail(404, 'Не найдено'); const j = dir === 'up' ? i - 1 : i + 1; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; };

  function gallery(b, old) {
    const image = b.image || (old && old.image); if (!image) throw fail(400, 'Фото: обязательное поле');
    return { id: old ? old.id : uid(), image, kind: str(b.kind, 60, 'Тип отряда', 1), name: str(b.name, 80, 'Название отряда', 1), school: str(b.school, 120, 'Учреждение образования', 1), city: str(b.city, 60, 'Город', 1) };
  }
  function doc(b, old) {
    const link = url(b.link, 'Ссылка'); if (!b.file && !link) throw fail(400, 'Загрузи PDF или укажи ссылку на документ');
    return { id: old ? old.id : uid(), label: str(b.label, 60, 'Метка'), title: str(b.title, 200, 'Название документа', 1), description: String(b.description || '').trim().slice(0, 700), file: b.file || '', preview: b.preview || '', link, linkText: link ? (str(b.linkText, 40, 'Текст ссылки') || 'Источник ↗') : '' };
  }
  function squad(b, old) {
    const acts = Array.isArray(b.actions) ? b.actions : [], photos = Array.isArray(b.photos) ? b.photos : [];
    if (acts.length > 8 || photos.length > 8) throw fail(400, 'Не больше 8 акций и 8 фотографий');
    const count = b.count === '' || b.count == null ? 0 : Number(b.count); if (!Number.isInteger(count) || count < 0) throw fail(400, 'Число волонтёров: целое число от 0');
    return { id: old ? old.id : uid(), abbr: str(b.abbr, 12, 'Аббревиатура', 1), city: str(b.city, 60, 'Город', 1), title: str(b.title, 120, 'Название отряда', 1), school: str(b.school, 120, 'Учреждение образования', 1), count, description: str(b.description, 600, 'Описание'),
      actions: acts.map((a, i) => { const o = { tag: str(a.tag, 40, 'Метка'), title: str(a.title, 120, `Акция ${i + 1}: название`, 1), text: str(a.text, 300, 'Описание') }; const l = url(a.link, 'Ссылка'); if (l) { o.link = l; o.linkText = str(a.linkText, 60, 'Текст ссылки') || 'Источник ↗'; } return o; }), photos };
  }
  function submission(b) {
    if (b.website) return null;
    const offerType = b.offerType === 'opportunity' ? 'opportunity' : 'vacancy', cat = str(b.catalogCategory, 60, 'Категория', 1);
    if (!CATS.includes(cat)) throw fail(400, 'Категория: выбери значение из списка');
    const gszUrl = url(b.gszUrl, 'Ссылка на запись ГСЗ');
    if (offerType === 'vacancy') { if (!gszUrl) throw fail(400, 'Для обычной вакансии нужна ссылка на запись в банке вакансий ГСЗ'); const u = new URL(gszUrl); if (u.hostname !== 'gsz.gov.by' || u.protocol !== 'https:') throw fail(400, 'Ссылка должна вести на https://gsz.gov.by/…'); }
    const tg = str(b.telegram, 40, 'Telegram организации').replace(/^@+/, '');
    if (tg && !/^[A-Za-z0-9_]{4,32}$/.test(tg)) throw fail(400, 'Telegram организации: укажи имя пользователя вида @organization');
    const email = str(b.email, 120, 'Email организации');
    if (email && !validEmail(email)) throw fail(400, 'Email организации: некорректный адрес');
    const replyToken = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    return { id: uid(), status: 'pending', createdAt: new Date().toISOString(), replyToken, telegram: tg, email, offerType, catalogCategory: cat, gszUrl, title: str(b.title, 100, 'Название', 1), employer: str(b.employer, 100, 'Организация', 1), city: str(b.city, 60, 'Город', 1), sphere: str(b.sphere, 60, 'Сфера'), pay: str(b.pay, 80, 'Оплата / условия', 1), schedule: str(b.schedule, 80, 'График'), description: String(b.description || '').trim().slice(0, 1200) || (() => { throw fail(400, 'Описание: обязательное поле'); })() };
  }
  function response(b) {
    if (b.website) return null;
    const vm = /^sub-([a-z0-9]+)$/.exec(str(b.vacancyId, 40, 'Вакансия', 1)); if (!vm) throw fail(400, 'Вакансия не найдена');
    const name = str(b.name, 60, 'Имя', 1); if (name.length < 2) throw fail(400, 'Имя: не короче 2 символов');
    const telegram = str(b.telegram, 40, 'Твой Telegram', 1).replace(/^@+/, '');
    if (!/^[A-Za-z0-9_]{4,32}$/.test(telegram)) throw fail(400, 'Telegram: укажи имя пользователя вида @username');
    const message = str(b.message, 800, 'Сообщение', 1); if (message.length < 5) throw fail(400, 'Сообщение: напиши чуть подробнее (от 5 символов)');
    if (!b.consent) throw fail(400, 'Нужно согласие на передачу контакта организации');
    return { id: uid(), submissionId: vm[1], name, telegram, message, createdAt: new Date().toISOString() };
  }

  async function handle(method, route, b) {
    let m0;
    if (route === 'public' && method === 'GET') return { gallery: db.gallery, volunteers: db.volunteers, documents: db.documents, vacancies: db.submissions.filter(s => s.status === 'approved').map(pubVacancy), botUsername: DEMO_BOT };
    if (route === 'ai/explain' && method === 'POST') {
      const title = str(b.title, 100, 'Название', 1), key = aiKey(title), hit = (db.explanations || []).find(x => x.key === key);
      if (hit) return { text: hit.text, source: hit.source };
      return { text: `ДЕМО-РЕЖИМ. Здесь был бы ответ ИИ про работу «${title}»: на настоящем сервере он коротко и простым языком объяснит, что делает человек на этой работе, какие навыки нужны и на что обратить внимание.`, source: 'ai' };
    }
    if (route === 'submissions' && method === 'POST') { const it = submission(b); let replyLink = ''; if (it) { db.submissions.unshift(it); save(); replyLink = botLink(it); } return { ok: true, replyLink }; }
    if (route === 'responses' && method === 'POST') {
      const it = response(b); if (!it) return { ok: true, delivered: false, telegramDelivered: false, emailSent: false };
      const sub = db.submissions.find(s => s.id === it.submissionId);
      if (!sub || sub.status !== 'approved') throw fail(404, 'Вакансия не найдена или снята с публикации');
      db.responses = db.responses || []; db.responses.unshift(it); save();
      return { ok: true, delivered: false, telegramDelivered: false, emailSent: false };
    }
    if (route === 'admin/login' && method === 'POST') {
      if (String(b.login).trim().toLowerCase() !== DEMO_LOGIN || b.password !== DEMO_PASS) throw fail(401, 'Неверный логин или пароль');
      sessionStorage.setItem(SKEY, '1'); return { login: DEMO_LOGIN, csrf: 'demo', mustChange: false };
    }
    if (route === 'admin/me') { if (!authed()) throw fail(401, 'Нужен вход'); return { login: DEMO_LOGIN, csrf: 'demo', mustChange: false }; }
    if (!route.startsWith('admin/')) throw fail(404, 'Не найдено');
    if (!authed()) throw fail(401, 'Нужен вход');
    if (route === 'admin/logout') { sessionStorage.removeItem(SKEY); return { ok: true }; }
    if (route === 'admin/password') throw fail(400, 'В демо-режиме смена пароля отключена');
    if (route === 'admin/state') return { gallery: db.gallery, volunteers: db.volunteers, documents: db.documents, explanations: db.explanations, aiEnabled: false, submissions: db.submissions, responses: db.responses || [], categories: CATS, botUsername: DEMO_BOT, tgEnabled: false };
    if (route === 'admin/upload') { const u = await shrink(b.dataUrl); return { url: u }; }
    if (route === 'admin/explanations' && method === 'POST') {
      const title = str(b.title, 100, 'Название работы', 1), text = str(b.text, 1200, 'Пояснение', 1), key = aiKey(title);
      if (text.length < 20) throw fail(400, 'Пояснение слишком короткое'); if (db.explanations.some(x => x.key === key)) throw fail(400, 'Пояснение для этой работы уже есть — измени его в списке');
      const it = { id: uid(), key, title, text, source: 'manual', createdAt: new Date().toISOString() }; db.explanations.unshift(it); save(); return it;
    }
    if ((m0 = /^admin\/explanations\/([^/]+)$/.exec(route))) {
      const i = db.explanations.findIndex(x => x.id === m0[1]); if (i < 0) throw fail(404, 'Не найдено');
      if (method === 'PUT') { const text = str(b.text, 1200, 'Пояснение', 1); if (text.length < 20) throw fail(400, 'Пояснение слишком короткое'); Object.assign(db.explanations[i], { text, source: 'manual' }); save(); return db.explanations[i]; }
      if (method === 'DELETE') { db.explanations.splice(i, 1); save(); return { ok: true }; }
    }
    if (route === 'admin/upload-doc') { if (!/^data:application\/pdf;base64,/.test(b.dataUrl || '')) throw fail(400, 'Нужен файл в формате PDF'); if (b.dataUrl.length > 2000000) throw fail(400, 'В демо-режиме PDF не больше 1,5 МБ'); return { url: b.dataUrl }; }
    let m;
    if (route === 'admin/documents' && method === 'POST') { const it = doc(b); db.documents.push(it); save(); return it; }
    if ((m = /^admin\/documents\/([^/]+)(\/move)?$/.exec(route))) {
      const i = db.documents.findIndex(x => x.id === m[1]); if (i < 0) throw fail(404, 'Не найдено');
      if (m[2]) { move(db.documents, m[1], b.dir); save(); return { ok: true }; }
      if (method === 'PUT') { db.documents[i] = doc(b, db.documents[i]); save(); return db.documents[i]; }
      if (method === 'DELETE') { db.documents.splice(i, 1); save(); return { ok: true }; }
    }
    if (route === 'admin/gallery' && method === 'POST') { const it = gallery(b); db.gallery.push(it); save(); return it; }
    if ((m = /^admin\/gallery\/([^/]+)(\/move)?$/.exec(route))) {
      const i = db.gallery.findIndex(x => x.id === m[1]); if (i < 0) throw fail(404, 'Не найдено');
      if (m[2]) { move(db.gallery, m[1], b.dir); save(); return { ok: true }; }
      if (method === 'PUT') { db.gallery[i] = gallery(b, db.gallery[i]); save(); return db.gallery[i]; }
      if (method === 'DELETE') { db.gallery.splice(i, 1); save(); return { ok: true }; }
    }
    if (route === 'admin/volunteers' && method === 'POST') { const it = squad(b); db.volunteers.push(it); save(); return it; }
    if ((m = /^admin\/volunteers\/([^/]+)(\/move)?$/.exec(route))) {
      const i = db.volunteers.findIndex(x => x.id === m[1]); if (i < 0) throw fail(404, 'Не найдено');
      if (m[2]) { move(db.volunteers, m[1], b.dir); save(); return { ok: true }; }
      if (method === 'PUT') { db.volunteers[i] = squad(b, db.volunteers[i]); save(); return db.volunteers[i]; }
      if (method === 'DELETE') { db.volunteers.splice(i, 1); save(); return { ok: true }; }
    }
    if ((m = /^admin\/submissions\/([^/]+)\/contact$/.exec(route)) && method === 'POST') {
      const i = db.submissions.findIndex(x => x.id === m[1]); if (i < 0) throw fail(404, 'Не найдено');
      const email = str(b.email, 120, 'Email организации');
      if (email && !validEmail(email)) throw fail(400, 'Email организации: некорректный адрес');
      db.submissions[i].email = email; save(); return { ok: true, email };
    }
    if ((m = /^admin\/submissions\/([^/]+)(\/decision)?$/.exec(route))) {
      const i = db.submissions.findIndex(x => x.id === m[1]); if (i < 0) throw fail(404, 'Не найдено');
      if (!m[2] && method === 'DELETE') { db.submissions.splice(i, 1); db.responses = (db.responses || []).filter(r => !r || r.submissionId !== m[1]); save(); return { ok: true }; }
      if (m[2] && method === 'POST') {
        const s = db.submissions[i]; if (!['approved', 'rejected', 'pending'].includes(b.status)) throw fail(400, 'Некорректный статус');
        if (b.status === 'approved' && s.offerType === 'vacancy' && b.checked !== true) throw fail(400, 'Подтверди, что сверил вакансию с записью в банке вакансий ГСЗ');
        if (!s.replyToken) s.replyToken = replyToken();
        Object.assign(s, { status: b.status, note: str(b.note, 300, 'Комментарий'), reviewedBy: DEMO_LOGIN, reviewedAt: new Date().toISOString(), checked: b.status === 'approved' && !!b.checked }); save(); return s;
      }
    }
    throw fail(404, 'Не найдено');
  }

  function strip() {
    if (!/\/admin\/?(index\.html)?$/.test(location.pathname) || document.getElementById('demoStrip')) return;
    const st = document.createElement('style');
    st.textContent = '#demoStrip{position:sticky;top:0;z-index:90;display:flex;gap:14px;justify-content:center;align-items:center;flex-wrap:wrap;padding:8px 14px;background:#202720;color:#f4f7f1;font:800 12px/1.4 Manrope,Arial,sans-serif;letter-spacing:.03em}#demoStrip b{color:#e0be66}#demoStrip button{border:1px solid #8a948a;background:none;color:#f4f7f1;padding:4px 10px;font:inherit;cursor:pointer}';
    document.head.append(st);
    const d = document.createElement('div'); d.id = 'demoStrip';
    d.innerHTML = '<span>ДЕМО-РЕЖИМ · данные хранятся только в этом браузере · вход: <b>admin</b> / <b>demo12345</b></span>';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Сбросить демо';
    b.onclick = () => { if (confirm('Вернуть демо к начальному состоянию?')) { localStorage.removeItem(KEY); location.reload(); } };
    d.append(b); document.body.prepend(d);
  }

  window.fetch = async function (input, init) {
    const u = typeof input === 'string' ? input : input.url;
    const m = /(?:^|\/)api\/(public|submissions|responses|ai\/explain|admin\/[^?]*)(?:\?.*)?$/.exec(u);
    if (!m) return realFetch(input, init);
    if (!active) {
      try { const r = await realFetch(input, init); if ((r.headers.get('content-type') || '').includes('json')) return r; } catch { /* сервера нет */ }
      active = true; db = load(); if (document.body) strip(); else document.addEventListener('DOMContentLoaded', strip);
    }
    const method = ((init && init.method) || 'GET').toUpperCase();
    let body = {}; try { body = init && init.body ? JSON.parse(init.body) : {}; } catch { /* пусто */ }
    try { return new Response(JSON.stringify(await handle(method, m[1], body)), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    catch (e) { return new Response(JSON.stringify({ error: e.message || 'Ошибка' }), { status: e.status || 500, headers: { 'Content-Type': 'application/json' } }); }
  };
})();
