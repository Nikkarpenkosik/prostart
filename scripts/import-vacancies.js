#!/usr/bin/env node
'use strict';
/*
 * Импорт реальных вакансий из открытых источников в data/vacancies.js.
 *
 * Примеры:
 *   node scripts/import-vacancies.js --source rabota --query "стажёр" --pages 1 --per-page 20
 *   node scripts/import-vacancies.js --source rework --limit 150 --details 40
 *   node scripts/import-vacancies.js --source xml --url https://example.by/vacancies.xml
 *   node scripts/import-vacancies.js --source json --file ./export/vacancies.json
 *
 * Требования к источнику:
 *   • rabota — публичный поиск вакансий api.rabota.by (семейство API hh.ru), без авторизации.
 *     Нужен осмысленный User-Agent: переменная окружения RABOTA_USER_AGENT или --user-agent.
 *     Данные отдаются со ссылкой на исходную вакансию (sourceUrl), текст не искажается.
 *   • rework — публичный API rework.by v2 без ключей: GET https://rework.by/api/v2/vacancies
 *     (поиск опубликованных) и GET /api/v2/vacancies/{id} (полное описание).
 *     API отдаёт и архивные, и просроченные вакансии (expires_at в прошлом) — импортёр их пропускает.
 *     --limit N — сколько последних актуальных вакансий взять (по умолчанию 150, 0 — все);
 *     --details N — для скольких из них догрузить полное описание (по умолчанию 36).
 *   • gsz — официальный поиск временных вакансий для учащейся молодёжи на gsz.gov.by
 *     (temporary_for_students=on, возраст 14–16 и 16–18). Импортёр обходит список и карточки
 *     с паузами, а затем отбирает только подходящие подросткам вакансии: без тяжёлых и опасных
 *     профессий, спецобразования, опыта работы, ночных/трёх смен и вахты. В фид они попадают
 *     с пометкой «Для подростков», возрастом (minAge/ageLabel) и ссылкой на запись в ГСЗ.
 *   • xml — RSS 2.0 (<item>) или фид с блоками <vacancy>.
 *   • json — массив или { items: [...] } с уже нормализованными полями.
 *
 * Скрипт ничего не публикует сам: он перезаписывает только data/vacancies.js (или файл из --out).
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_OUT = path.join(ROOT, 'data', 'vacancies.js');
const RABOTA_BASE = 'https://api.rabota.by/vacancies';
const REWORK_BASE = 'https://rework.by/api/v2/vacancies';
const REWORK_CACHE = path.join(ROOT, '.cache', 'rework-cards.json');
const DEFAULT_UA = 'PROSTART-vacancy-import/1.0 (https://github.com/Nikkarpenkosik/prostart)';

const CATEGORY_RULES = [
  ['IT', /(it\b|айти|программ|разработчик|python|java|javascript|frontend|backend|верстк|тестировщ|системн\w* администратор|поддержк\w* пользовател|аналитик данных|devops|1с[- ]?разработ|разработк\w* (?:сайт|приложен|по|веб|программ))/i],
  ['Онлайн', /(удал[её]нн|онлайн|копирайт|контент|смм|smm|таргетолог|дизайн)/i],
  ['Логистика', /(склад|логист|курьер|доставк|комплектовщ|упаковщ|водител|тракторист|машинист|грузчик|кладовщик|экспедитор)/i],
  ['Торговля', /(продав|продаж|кассир|торгов|магазин|мерчендайз|реализац)/i],
  ['Образование', /(репетитор|преподават|воспитател|вожат|ассистент учител|педагог|библиотек|методист)/i],
  ['Культура', /(культур|музей|театр|выставк|фотограф|фотостуди|сцен|аниматор)/i],
  ['Спорт', /(спорт|фитнес|тренер|инструктор по|бассейн)/i],
  ['Медицина', /(врач|медсестр|медицинск|фельдшер|фармац|провизор|стоматолог|санитар|ветеринар)/i],
  ['Сервис', /(официант|бариста|бармен|кофейн|ресторан|кафе|администратор|хостес|уборк|уборщ|клининг|дворник|мойщик|горничн|повар|кондитер|кухонн|помощник|оператор пункта|пункт выдачи|маникюр|педикюр|парикмахер|визажист|косметолог|массаж|быстрого обслуживания)/i],
  ['Сельское хозяйство', /(сельск|агро|теплиц|ферм|урожа|растениевод|животновод|осеменен|молочно|зоотехник)/i],
  ['Строительство', /(строит|каменщ|бетонщ|монтажник|монтаж\w* (?:металл|конструкц|оборудован)|сварщ|маляр|штукатур|плиточн|кровельщ|электромонт|электромонтаж|сантехник|жестянщ|рихтовщ|кузовщ|арматурщ|прораб|стропальщ|геодезист|проектировщ|дорожн\w* рабоч)/i],
  ['Производство', /(производств|завод|оператор линии|котельной|слесар|станочник|токар|фрезеров|штампов|швея|швейн|пищев|хлеб|пекар|выпечк|формовщик|наладчик|аппаратчик|сборщик|распиловщик|рабочий|инженер|технолог|энергетик|механ|электродиспетчер|мастер службы|литейщ)/i],
  ['Финансы', /(бухгалтер|финанс|экономист|аудитор|банк|кредитн|страхов)/i],
  ['Офис', /(юрист|юрисконсульт|кадров|секретар|делопроизвод|офис|менеджмент|начальник|директор|руководител)/i],
  ['Охрана', /(охранник|сторож|служба безопасности|инкассатор)/i]
];

function stripHtml(value) {
  return decodeEntities(String(value == null ? '' : value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, ' '))
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => (named[n.toLowerCase()] !== undefined ? named[n.toLowerCase()] : m));
}
function safeHttpUrl(value, base) {
  try {
    const u = new URL(String(value || '').trim(), base || undefined);
    return /^https?:$/.test(u.protocol) ? u.href : '';
  } catch { return ''; }
}
function trimText(value, max) {
  const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}
function guessCategory(text) {
  const s = String(text || '');
  for (const [name, re] of CATEGORY_RULES) if (re.test(s)) return name;
  return 'Разное';
}
function formatSalary(salary) {
  if (!salary) return 'Оплата по договорённости';
  const currency = /BYN|BYR|бел/i.test(salary.currency || '') || !salary.currency ? 'BYN' : salary.currency;
  const from = Number.isFinite(salary.from) && salary.from > 0 ? salary.from : null;
  const to = Number.isFinite(salary.to) && salary.to > 0 ? salary.to : null;
  const period = salary.type && typeof salary.type === 'object' ? trimText(salary.type.name || '', 30) : '';
  let text = '';
  if (from && to && from !== to) text = `от ${from} до ${to} ${currency}`;
  else if (from) text = `от ${from} ${currency}`;
  else if (to) text = `до ${to} ${currency}`;
  if (!text) return 'Оплата по договорённости';
  return period ? `${text} ${period}` : text;
}
function normalizeItem(raw, meta = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const title = trimText(raw.title || raw.name || raw.position, 120);
  if (!title) return null;
  const sourceUrl = safeHttpUrl(raw.sourceUrl || raw.url || raw.link, meta.baseUrl);
  const sourceName = trimText(raw.sourceName || meta.sourceName || '', 60) || 'Открытый источник';
  const sourceId = trimText(raw.sourceId || meta.sourceId || 'feed', 30);
  const short = trimText(stripHtml(raw.short || raw.description || ''), 220) || 'Условия и обязанности — в карточке источника.';
  const description = trimText(stripHtml(raw.description || raw.short || ''), 1500) || short;
  const requirements = Array.isArray(raw.requirements) ? raw.requirements.map(x => trimText(stripHtml(x), 200)).filter(Boolean).slice(0, 8) : [];
  const item = {
    id: trimText(raw.id || `${sourceId}-${raw.sourceKey || ''}`, 80) || `${sourceId}-${Math.abs(hashCode(title + '|' + (raw.employer || ''))).toString(36)}`,
    title,
    employer: trimText(stripHtml(raw.employer || raw.company || raw.organization || ''), 120) || 'Работодатель не указан',
    city: trimText(stripHtml(raw.city || raw.region || raw.area || ''), 60) || 'Беларусь',
    category: trimText(raw.category || guessCategory(title + ' ' + short), 60) || 'Разное',
    pay: trimText(stripHtml(raw.pay || raw.salary || ''), 90) || 'Оплата по договорённости',
    schedule: trimText(stripHtml(raw.schedule || ''), 90) || 'График уточняется',
    short,
    description,
    requirements,
    ageLabel: trimText(raw.ageLabel || '', 120) || 'Возрастные условия уточняются у работодателя',
    tag: trimText(raw.tag || '', 40) || 'Вакансия',
    sourceId,
    sourceName,
    sourceUrl,
    publishedAt: trimText(raw.publishedAt || '', 40),
    validUntil: trimText(raw.validUntil || '', 40),
    status: ['open', 'filled', 'expired', 'archived'].includes(raw.status) ? raw.status : 'open',
    external: sourceUrl ? true : !!raw.external
  };
  /* Необязательные поля для подростковых вакансий: числовой возраст для фильтра и ссылка на ГСЗ. */
  const minAge = Number(raw.minAge), maxAge = Number(raw.maxAge);
  if (raw.minAge !== undefined && raw.minAge !== null && raw.minAge !== '' && Number.isFinite(minAge)) item.minAge = minAge;
  if (raw.maxAge !== undefined && raw.maxAge !== null && raw.maxAge !== '' && Number.isFinite(maxAge)) item.maxAge = maxAge;
  if (raw.teenFriendly === true) item.teenFriendly = true;
  if (/^https:\/\/gsz\.gov\.by\//i.test(String(raw.gszUrl || ''))) item.gszUrl = String(raw.gszUrl);
  const contactEmail = extractEmail(raw.contactEmail || raw.email || '');
  if (contactEmail) item.contactEmail = contactEmail;
  return item;
}
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,20}$/;
function extractEmail(value) {
  const s = String(value == null ? '' : value).trim().replace(/^mailto:/i, '').split(/[?&#\s,;]+/)[0];
  return s.length <= 120 && EMAIL_RE.test(s) ? s.toLowerCase() : '';
}
/* Email из карточки: сначала mailto:-ссылки, затем строка «E-mail» / «Электронная почта». */
function extractEmailFromHtml(html) {
  const text = String(html || '');
  for (const m of text.matchAll(/href\s*=\s*["']mailto:([^"'?#]+)[^"']*["']/gi)) {
    const email = extractEmail(decodeEntities(m[1]));
    if (email) return email;
  }
  const plain = gszClean(text);
  const near = /(?:e-?mail|электронн(?:ая|ый)\s+(?:почта|адрес)|почта)\s*[:\-–—]?\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,20})/i.exec(plain);
  return near ? extractEmail(near[1]) : '';
}
function hashCode(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) | 0; return h; }

/* ---------- rabota.by (API в формате hh.ru) ---------- */
function fromRabota(payload, opts = {}) {
  const items = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.items) ? payload.items : []);
  const out = [];
  for (const it of items) {
    if (!it || it.archived === true || !it.id || !it.name) continue;
    const roles = Array.isArray(it.professional_roles) ? it.professional_roles.map(r => (r && r.name) || '').join(' ') : '';
    const responsibility = stripHtml(it.snippet && it.snippet.responsibility || '');
    const requirement = stripHtml(it.snippet && it.snippet.requirement || '');
    const alternate = safeHttpUrl(it.alternate_url || (opts.siteBase ? opts.siteBase + '/vacancy/' + it.id : ''));
    const item = normalizeItem({
      id: 'rabota-' + it.id,
      title: stripHtml(it.name),
      employer: (it.employer && it.employer.name) || '',
      city: (it.area && it.area.name) || '',
      category: guessCategory([it.name, roles, responsibility].join(' ')),
      pay: formatSalary(it.salary),
      schedule: (it.schedule && it.schedule.name) || (Array.isArray(it.work_format) && it.work_format[0] && it.work_format[0].name) || '',
      short: responsibility || requirement,
      description: [responsibility, requirement ? 'Требования: ' + requirement : ''].filter(Boolean).join('\n\n'),
      requirements: requirement ? [requirement] : [],
      ageLabel: 'Возрастные условия уточняются у работодателя',
      sourceId: 'rabota',
      sourceName: opts.sourceName || 'rabota.by',
      sourceUrl: alternate,
      publishedAt: it.published_at || '',
      status: 'open'
    });
    if (item) out.push(item);
  }
  return out;
}

/* ---------- rework.by (публичный API v2) ---------- */
/* Отрасль rework.by → категория каталога ПРОСТАРТ (если отрасль не распознана — guessCategory). */
const REWORK_SECTOR_RULES = [
  [/^(IT\b|Интернет|связь|телеком)/i, 'IT'],
  [/^(Маркетинг|Дизайн|СМИ)/i, 'Онлайн'],
  [/^(Транспорт|Службы доставки|Закупки)/i, 'Логистика'],
  [/^Продажи/i, 'Торговля'],
  [/^(Наука|образование)/i, 'Образование'],
  [/^(Искусство|культура)/i, 'Культура'],
  [/^(Спорт|фитнес)/i, 'Спорт'],
  [/^(Туризм|Услуги|Домашний персонал)/i, 'Сервис'],
  [/^Сельское хозяйство/i, 'Сельское хозяйство'],
  [/^Строительство/i, 'Строительство'],
  [/^(Промышленность|Рабочий персонал|Сырье)/i, 'Производство'],
  [/^Медицина/i, 'Медицина'],
  [/^(Бухгалтерия|Банки|Страхование)/i, 'Финансы'],
  [/^(Административная|Кадры|Консалтинг|Государственная|Юриспруденция)/i, 'Офис'],
  [/^Безопасность/i, 'Охрана'],
  [/^(Некоммерческие|волонтерство)/i, 'Волонтёрство']
];
function reworkCategory(sectors, text) {
  const names = Array.isArray(sectors) ? sectors.map(s => (s && typeof s === 'object' ? s.name : s) || '').filter(Boolean) : [];
  for (const name of names) {
    for (const [re, cat] of REWORK_SECTOR_RULES) if (re.test(name)) return cat;
  }
  return guessCategory(text);
}
function isExpiredRework(it, nowMs) {
  if (!it || !it.expires_at) return false;
  const t = Date.parse(it.expires_at);
  return Number.isFinite(t) && t < nowMs;
}
function fromRework(payload, opts = {}) {
  const items = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.items) ? payload.items : []);
  const details = opts.details && typeof opts.details === 'object' ? opts.details : {};
  const nowMs = opts.now instanceof Date ? opts.now.getTime() : (typeof opts.now === 'number' ? opts.now : (opts.now ? Date.parse(opts.now) : Date.now()));
  const out = [];
  for (const it of items) {
    if (!it || it.archived === true || !it.id || !it.name) continue;
    if (isExpiredRework(it, Number.isFinite(nowMs) ? nowMs : Date.now())) continue;
    const id = String(it.id);
    const card = details[id] && typeof details[id] === 'object' ? details[id] : null;
    const src = card || (it.description ? it : {});
    const loc = (it.location && typeof it.location === 'object') ? it.location : {};
    const sectors = Array.isArray(src.sectors) ? src.sectors.map(s => (s && s.name) || '').filter(Boolean) : [];
    const skills = Array.isArray(src.skills) ? src.skills.map(s => trimText(typeof s === 'string' ? s : (s && s.name) || '', 120)).filter(Boolean) : [];
    const description = stripHtml(src.description || '');
    const experience = src.experience && src.experience.name ? String(src.experience.name) : '';
    const requirements = [];
    if (experience) requirements.push('Опыт: ' + experience);
    for (const s of skills) if (!requirements.includes(s)) requirements.push(s);
    const city = (loc.city && loc.city.name) || (it.area && it.area.name) || (loc.region && loc.region.name) || '';
    const item = normalizeItem({
      id: 'rework-' + id,
      title: stripHtml(it.name),
      employer: (it.employer && it.employer.name) || '',
      city,
      category: reworkCategory(sectors, [it.name, sectors.join(' '), description.slice(0, 300)].join(' ')),
      pay: formatSalary(it.salary),
      schedule: (it.employment && it.employment.name) || '',
      short: description,
      description,
      requirements,
      ageLabel: 'Возрастные условия уточняются у работодателя',
      sourceId: 'rework',
      sourceName: opts.sourceName || 'rework.by',
      sourceUrl: safeHttpUrl(it.alternate_url || '', 'https://rework.by/'),
      publishedAt: it.published_at || '',
      validUntil: it.expires_at || '',
      status: 'open'
    });
    if (item) out.push(item);
  }
  return out;
}

/* ---------- gsz.gov.by: временная занятость учащейся молодёжи ----------
   Официальный поиск ГСЗ с фильтром «Для учащейся молодёжи в рамках временной занятости»
   (tfs=0 — 14–16 лет, tfs=1 — 16–18 лет). Страницы отдаются HTML, поэтому импортёр
   разбирает список и карточки, делая паузы между запросами. В каталог попадают только
   вакансии, которые действительно подходят подросткам: лёгкий труд без специального
   образования, опыта, личного автомобиля, ночных/трёх смен, вахты и командировок. */
const GSZ_BASE = 'https://gsz.gov.by';
const GSZ_SEARCH_URL = GSZ_BASE + '/registration/vacancy-search/';
const GSZ_SEARCH_QUERY = 'temporary_for_students=on&tfs=0&tfs=1';
const GSZ_SPHERE_RULES = [
  [/^(IT|Информационные технологии|Телекоммуникации)/i, 'IT'],
  [/^(Маркетинг|Реклама|PR|СМИ)/i, 'Онлайн'],
  [/^(Транспорт|Логистика|Склад|Автобизнес)/i, 'Логистика'],
  [/^(Продажи|Закупки|Торговля|Розничная)/i, 'Торговля'],
  [/^(Образование|Наука)/i, 'Образование'],
  [/^(Искусство|Культура|Развлечения)/i, 'Культура'],
  [/^(Спорт|Фитнес)/i, 'Спорт'],
  [/^(Здравоохранение|Медицина)/i, 'Медицина'],
  [/^(Туризм|Гостиницы|Рестораны|Услуги|Сервис|ЖКХ)/i, 'Сервис'],
  [/^(Сельское хозяйство|Экология|Ветеринария)/i, 'Сельское хозяйство'],
  [/^(Строительство|Ремонт|Недвижимость)/i, 'Строительство'],
  [/^(Промышленность|Производство|Легкая промышленность|Пищевая|Обрабатывающая)/i, 'Производство'],
  [/^(Финансы|Банки|Страхование|Бухгалтерия)/i, 'Финансы'],
  [/^(Административная|Кадры|Юриспруденция|Государственная)/i, 'Офис'],
  [/^(Безопасность|Охрана)/i, 'Охрана']
];
const GSZ_EXCLUDE_TITLE = /(каменщик|штукатур|маляр|слесар|сантехник|сварщ|электромонт|грузчик|водител|машинист|тракторист|оператор станков|начальник|директор|руководител|заведующ|повар|столяр|грибовод|мойщик-уборщик подвижного состава|воспитатель дошкольного)/i;

function gszClean(value) {
  return decodeEntities(String(value == null ? '' : value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, ' '))
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
function gszOneLine(value) {
  return gszClean(value).replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
}
function gszAttr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(String(tag || ''));
  return m ? decodeEntities(m[2] !== undefined ? m[2] : m[3]) : '';
}
function parseGszList(html) {
  const out = [];
  for (const part of String(html || '').split(/<div class="job-block\b/).slice(1)) {
    const block = '<div class="job-block' + part;
    const a = /<h4 class="job-title">\s*<a\b([^>]*)>([\s\S]*?)<\/a>/i.exec(block);
    if (!a) continue;
    const href = gszAttr(a[1], 'href');
    if (!href) continue;
    const title = gszOneLine(gszAttr(a[1], 'title') || a[2]);
    const salary = gszOneLine((/<span class="salary">([\s\S]*?)<\/span>/i.exec(block) || [])[1] || '');
    const employer = gszOneLine((/<li class="org[^"]*">[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(block) || [])[1] || '');
    const address = gszOneLine((/<span class="address">([\s\S]*?)<\/span>/i.exec(block) || [])[1] || '');
    out.push({ href, title, salary, employer, address });
  }
  return out;
}
function parseGszDetail(html) {
  const text = String(html || '');
  const rows = [];
  const re = /<div class="col-6 col-lg-5 detail-head"><p>([\s\S]*?)<\/p><\/div>\s*<div class="col-6 col-lg-7[^"]*">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(text))) rows.push([gszOneLine(m[1]), gszClean(m[2])]);
  const h1 = gszOneLine((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(text) || [])[1] || '');
  const emp = /<b>Сведения о нанимателе<\/b><\/h2>\s*<div class="row">\s*<div class="col-lg-12"><p>([\s\S]*?)<\/p>/i.exec(text);
  return { h1, employer: emp ? gszOneLine(emp[1]) : '', rows, contactEmail: extractEmailFromHtml(text) };
}
function parseGszAge(ageRaw) {
  const raw = gszOneLine(ageRaw);
  const s = raw.toLowerCase();
  const ranges = [...s.matchAll(/с\s*(\d+)\s*до\s*(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]);
  const open = /старше\s*\d+/.test(s);
  let minAge = ranges.length ? Math.min(...ranges.map(r => r[0])) : null;
  if (!minAge) { const m = s.match(/с\s*(\d+)/); minAge = m ? Number(m[1]) : null; }
  let maxAge = ranges.length ? Math.max(...ranges.map(r => r[1])) : null;
  if (open) maxAge = null;
  let ageLabel = raw;
  if (minAge === 14 && maxAge === 16) ageLabel = 'с 14 до 16 лет';
  else if (minAge === 14 && maxAge === 18) ageLabel = 'с 14 до 18 лет';
  else if (minAge === 14 && !maxAge) ageLabel = 'с 14 лет';
  else if (minAge === 16 && maxAge === 18) ageLabel = 'с 16 до 18 лет';
  else if (minAge === 16 && !maxAge) ageLabel = 'с 16 лет';
  return { minAge, maxAge, ageLabel };
}
function formatGszPay(raw) {
  const nums = [...gszOneLine(raw).matchAll(/\d+(?:[.,]\d+)?/g)]
    .map(m => Number(m[0].replace(',', '.'))).filter(n => Number.isFinite(n) && n > 0);
  if (!nums.length) return 'Оплата по договорённости';
  const fmt = n => (Math.abs(n - Math.round(n)) < 0.005 ? String(Math.round(n)) : String(n).replace('.', ','));
  if (nums.length >= 2 && nums[0] !== nums[1]) return `от ${fmt(nums[0])} до ${fmt(nums[1])} руб.`;
  return `${fmt(nums[0])} руб.`;
}
function gszCityFromAddress(address) {
  const s = gszOneLine(address).replace(/^\s*\d{5,6}\s*,?\s*/, '');
  const cut = c => c.replace(/\s+(?:р-н|район|ул|улица|пр-т|просп|д|дом|каб|обл|область|пом|оф|корп|к)(?:[\s.]|$).*$/i, '').trim();
  let m = s.match(/(?:^|[\s,])(?:гп\.|г\.п\.|пгт\.?|п\.г\.т\.|аг\.|пос\.|ст\.)\s*([А-ЯЁа-яё][А-ЯЁа-яё-]*(?:\s+[А-ЯЁа-яё][А-ЯЁа-яё-]*)?)/);
  if (m) return cut(m[1]);
  m = s.match(/(?:^|[\s,])(?:г\.|гор\.|город)\s*([А-ЯЁа-яё][А-ЯЁа-яё-]*(?:\s+[А-ЯЁа-яё][А-ЯЁа-яё-]*)?)/);
  if (m) return cut(m[1]).replace(/-\d+$/, '');
  const district = (s.match(/р-н\s+([А-ЯЁа-яё-]+)/) || [])[1];
  m = s.match(/(?:^|[\s,])(?:п\.|д\.|дер\.)\s*([А-ЯЁа-яё][А-ЯЁа-яё-]*)/);
  if (district) return district + ' район';
  if (m) return m[1];
  m = s.match(/обл\.\s*([А-ЯЁа-яё-]+)/) || s.match(/([А-ЯЁа-яё-]+)\s+область/);
  if (m) return m[1] + ' обл.';
  return 'Беларусь';
}
function gszCategory(sphere, title, group, description) {
  for (const [re, cat] of GSZ_SPHERE_RULES) if (re.test(String(sphere || ''))) return cat;
  const byTitle = guessCategory(title || '');
  if (byTitle !== 'Разное') return byTitle;
  return guessCategory([group, sphere, description].join(' '));
}
function fromGsz(input, opts = {}) {
  const list = Array.isArray(input) ? input : (input && Array.isArray(input.list) ? input.list : []);
  const details = input && input.details && typeof input.details === 'object' ? input.details : {};
  const report = Array.isArray(opts.report) ? opts.report : null;
  const out = [];
  const seen = new Set();
  for (const it of list) {
    if (!it) continue;
    const href = String(it.href || it.url || '');
    const absUrl = safeHttpUrl(href, GSZ_BASE + '/');
    const uid = (href.match(/vacancy\/([^/?#]+)/) || [])[1] || (absUrl.match(/vacancy\/([^/?#]+)/) || [])[1] || '';
    if (!uid) continue;
    const detail = details[href] || details[absUrl] || details[uid];
    const title = gszOneLine(it.title || (detail && detail.h1) || '');
    if (!detail) { if (report) report.push({ id: 'gsz-' + uid, title, reasons: ['нет данных карточки'] }); continue; }
    const rm = {};
    for (const row of (Array.isArray(detail.rows) ? detail.rows : [])) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const k = gszOneLine(row[0]), v = gszClean(row[1]);
      if (k && !(k in rm)) rm[k] = v;
    }
    if (!title) continue;
    const employer = gszOneLine(detail.employer || it.employer);
    const address = gszOneLine(rm['Адрес рабочего места'] || it.address || '');
    const schedule = gszOneLine(rm['Режим рабочего времени'] || '');
    const education = gszOneLine(rm['Образование'] || '');
    const sphere = gszOneLine(rm['Сфера деятельности'] || '');
    const ageRaw = gszOneLine(rm['Для учащейся молодежи в рамках временной занятости'] || '');
    const age = parseGszAge(ageRaw);
    const expRaw = rm['Наличие опыта работы от (лет)'];
    const allText = Object.entries(rm).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n' + title + '\n' + employer;
    const reasons = [];
    if (!age.minAge || age.minAge > 17) reasons.push('возраст');
    if (/две смены|три смены|ночн/i.test(schedule)) reasons.push('сменный график');
    if (/профессионально-техническое|среднее специальное/i.test(education)) reasons.push('нужно спецобразование');
    if (GSZ_EXCLUDE_TITLE.test(title)) reasons.push('тяжёлая/опасная/руководящая работа');
    if (expRaw !== undefined && Number(String(expRaw).replace(',', '.')) > 0) reasons.push('нужен опыт работы');
    const car = rm['Наличие личного автомобиля'];
    if (car && !/^(нет|не требуется|отсутствует)$/i.test(car.trim())) reasons.push('нужен личный автомобиль');
    if (/(кандидат[а-яё]*\s+(?:\S+\s+){0,3}подобран|вакансия закрыта|набор закрыт|место занято|вакансия занята)/i.test(allText)) reasons.push('кандидат уже подобран');
    if (/трудоустройство граждан с инвалидностью/i.test(allText)) reasons.push('целевая категория');
    if (/^Строительство/i.test(sphere)) reasons.push('строительные работы');
    if (/(вахтов|командиров|ночн(?:ая|ые|ой|ых)?\s+смен)/i.test(allText)) reasons.push('вахта/командировки/ночь');
    if (/(?:^|[^\d])2\s*\/\s*2|3\s*\/\s*3|с\s*8\s*до\s*20|12[- ]?час/i.test(allText)) reasons.push('длинные смены');
    if (/подсобн/i.test(title) && !/сельское хозяйство|растениевод/i.test(sphere + ' ' + (rm['Группа занятий'] || ''))) reasons.push('неконкретные тяжёлые обязанности');
    if (reasons.length) {
      if (report) report.push({ id: 'gsz-' + uid, title, employer, city: gszCityFromAddress(address), reasons });
      continue;
    }
    const city = gszCityFromAddress(address);
    const pay = formatGszPay(rm['Заработная плата'] || it.salary);
    const dedupeKey = [title, employer, city, pay].join('|').toLowerCase();
    if (seen.has(dedupeKey)) {
      if (report) report.push({ id: 'gsz-' + uid, title, employer, city, reasons: ['дубликат вакансии'] });
      continue;
    }
    seen.add(dedupeKey);
    const descParts = [];
    if (rm['Обязанности']) descParts.push('Обязанности: ' + rm['Обязанности']);
    if (rm['Другие пожелания к соискателю']) descParts.push(rm['Другие пожелания к соискателю']);
    if (rm['Требования']) descParts.push('Требования: ' + rm['Требования']);
    if (rm['Условия']) descParts.push('Условия: ' + rm['Условия']);
    if (rm['Дополнительная информация']) descParts.push('Дополнительно: ' + rm['Дополнительная информация']);
    let description = descParts.join('\n\n');
    if (!description) {
      const group = rm['Группа занятий'] || title;
      description = `Временная занятость молодёжи: ${group}. Условия и обязанности — в карточке вакансии на портале ГСЗ.`;
    }
    if (address) description += `\n\nАдрес рабочего места: ${address}.`;
    const requirements = [];
    if (ageRaw) requirements.push('Возраст: ' + ageRaw);
    if (education) requirements.push('Образование: ' + education);
    if (expRaw !== undefined) requirements.push(Number(String(expRaw).replace(',', '.')) > 0 ? `Опыт работы: от ${expRaw} лет` : 'Опыт работы не требуется');
    if (rm['Предоставление жилья']) requirements.push('Жильё: ' + rm['Предоставление жилья']);
    const item = normalizeItem({
      id: 'gsz-' + uid,
      title,
      employer,
      city,
      category: gszCategory(sphere, title, rm['Группа занятий'] || '', description),
      pay,
      schedule,
      short: description,
      description,
      requirements,
      ageLabel: age.ageLabel || ageRaw,
      minAge: age.minAge,
      ...(age.maxAge ? { maxAge: age.maxAge } : {}),
      teenFriendly: true,
      tag: 'Для подростков',
      sourceId: 'gsz',
      sourceName: opts.sourceName || 'gsz.gov.by',
      sourceUrl: absUrl,
      gszUrl: absUrl,
      contactEmail: extractEmail((detail && detail.contactEmail) || (rm['E-mail'] || rm['Электронная почта'] || '')),
      publishedAt: '',
      validUntil: '',
      status: 'open',
      external: true
    });
    if (item) out.push(item);
  }
  return out;
}

/* ---------- XML / RSS фид ---------- */
function xmlTag(block, names) {
  for (const name of names) {
    const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
    if (m) return decodeEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
  }
  return '';
}
function fromXmlFeed(xml, meta = {}) {
  const text = String(xml || '');
  let blocks = [...text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m => m[1]);
  if (!blocks.length) blocks = [...text.matchAll(/<vacancy\b[^>]*>([\s\S]*?)<\/vacancy>/gi)].map(m => m[1]);
  const out = [];
  blocks.forEach((b, i) => {
    const link = xmlTag(b, ['link', 'url', 'alternate_url']);
    const sourceUrl = safeHttpUrl(link, meta.baseUrl);
    let sourceName = meta.sourceName || '';
    if (!sourceName && sourceUrl) { try { sourceName = new URL(sourceUrl).hostname.replace(/^www\./, ''); } catch { /* пусто */ } }
    const description = stripHtml(xmlTag(b, ['description', 'summary', 'content']));
    const item = normalizeItem({
      id: `${meta.sourceId || 'xml'}-${xmlTag(b, ['guid', 'id']) || i + 1}`,
      title: stripHtml(xmlTag(b, ['title', 'name', 'position'])),
      employer: stripHtml(xmlTag(b, ['company', 'employer', 'organization', 'org'])),
      city: stripHtml(xmlTag(b, ['city', 'region', 'area', 'location'])),
      category: stripHtml(xmlTag(b, ['category', 'sphere'])),
      pay: stripHtml(xmlTag(b, ['salary', 'pay', 'wage'])),
      schedule: stripHtml(xmlTag(b, ['schedule', 'employment', 'type'])),
      short: description,
      description,
      requirements: (xmlTag(b, ['requirements', 'requirement']) || '').split(/\s*[;•]\s*/).map(x => stripHtml(x)).filter(Boolean),
      sourceId: meta.sourceId || 'xml',
      sourceName,
      sourceUrl,
      publishedAt: xmlTag(b, ['pubDate', 'published', 'date', 'created']),
      validUntil: xmlTag(b, ['validUntil', 'expires', 'expire_date']),
      status: /^(true|1|closed|archived)$/i.test(xmlTag(b, ['archived', 'closed'])) ? 'archived' : 'open'
    }, meta);
    if (item) out.push(item);
  });
  return out;
}

/* ---------- Готовый JSON ---------- */
function fromJsonFeed(payload, meta = {}) {
  const items = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.items) ? payload.items : []);
  return items.map(raw => normalizeItem(raw, meta)).filter(Boolean);
}

function buildFeed(items, sources, now = new Date()) {
  const seen = new Set();
  const unique = [];
  for (const raw of items || []) {
    if (!raw || !raw.id || seen.has(raw.id)) continue;
    seen.add(raw.id); unique.push(raw);
  }
  unique.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  return { generatedAt: now.toISOString(), sources: sources || [], items: unique };
}
function toJsFile(feed) {
  const json = JSON.stringify(feed, null, 2).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `/*\n * Реальные вакансии из открытых источников (агрегатор).\n * Файл сгенерирован скриптом scripts/import-vacancies.js — правки вручную будут перезаписаны.\n * Источники: ${(feed.sources || []).map(s => `${s.name || s.id}${s.url ? ' (' + s.url + ')' : ''}`).join(', ') || 'нет'}\n * Сгенерировано: ${feed.generatedAt || '—'}; записей: ${(feed.items || []).length}.\n */\nwindow.VACANCY_FEED = ${json};\n`;
}

/* ---------- CLI ---------- */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2), next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true; else { out[key] = next; i++; }
  }
  return out;
}
async function fetchJson(url, headers) {
  const res = await fetch(url, { headers: { Accept: 'application/json', ...headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  try { return JSON.parse(text); } catch { throw new Error('Ответ источника — не JSON'); }
}
async function fetchText(url, headers) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  return text;
}
async function runCli(argv) {
  const args = parseArgs(argv);
  const source = String(args.source || 'rabota').toLowerCase();
  const outFile = path.resolve(ROOT, args.out || DEFAULT_OUT);
  let items = [], sourceMeta = {};
  if (source === 'rabota') {
    const ua = args['user-agent'] || process.env.RABOTA_USER_AGENT || DEFAULT_UA;
    const pages = Math.max(1, Math.min(20, Number(args.pages) || 1));
    const perPage = Math.max(1, Math.min(100, Number(args['per-page']) || 20));
    const base = args.url || RABOTA_BASE;
    sourceMeta = { id: 'rabota', name: 'rabota.by', url: base + (args.query ? `?text=${encodeURIComponent(args.query)}` : '') };
    for (let page = 0; page < pages; page++) {
      const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
      if (args.query) params.set('text', args.query);
      if (args.area) params.set('area', args.area);
      const payload = await fetchJson(`${base}?${params}`, { 'User-Agent': ua });
      const batch = fromRabota(payload, { sourceName: 'rabota.by' });
      items.push(...batch);
      const totalPages = Number(payload && payload.pages) || 1;
      if (!payload || !payload.items || !payload.items.length || page + 1 >= totalPages) break;
      await new Promise(r => setTimeout(r, 300));
    }
  } else if (source === 'rework') {
    const ua = args['user-agent'] || DEFAULT_UA;
    const base = String(args.url || REWORK_BASE).replace(/\/+$/, '');
    const perPage = Math.max(1, Math.min(50, Number(args['per-page']) || 50));
    const maxPages = Math.max(1, Math.min(60, Number(args.pages) || 60));
    const limitArg = args.limit === undefined ? 150 : Number(args.limit);
    const limit = Number.isFinite(limitArg) && limitArg > 0 ? Math.floor(limitArg) : 0;
    const raw = [];
    const seenIds = new Set();
    let page = 0, pages = 1, listRequests = 0;
    while (page < pages && page < maxPages) {
      const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
      if (args.query) params.set('text', args.query);
      if (args.sector) params.set('sector_id', args.sector);
      if (args.employer) params.set('employer_id', args.employer);
      let payload;
      try {
        payload = await fetchJson(`${base}?${params}`, { 'User-Agent': ua, Accept: 'application/json' });
      } catch (err) {
        if (raw.length && /HTTP 429/.test(err.message)) {
          console.error('rework.by ограничил частоту запросов (60 запросов за 10 минут) — используем уже полученные страницы.');
          break;
        }
        throw err;
      }
      listRequests++;
      const batch = payload && Array.isArray(payload.items) ? payload.items : [];
      for (const it of batch) {
        if (!it || !it.id || it.archived === true) continue;
        if (isExpiredRework(it, Date.now())) continue;
        const id = String(it.id);
        if (seenIds.has(id)) continue;
        seenIds.add(id);
        raw.push(it);
      }
      pages = Math.max(1, Number(payload && payload.pages) || 1);
      if (!batch.length) break;
      page++;
      if (page < pages && page < maxPages) await new Promise(r => setTimeout(r, 300));
    }
    raw.sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
    const picked = limit ? raw.slice(0, limit) : raw;

    /* Полные карточки (описание, отрасль, опыт, навыки) кэшируются в .cache/rework-cards.json:
       API отдаёт не больше 60 запросов за 10 минут, поэтому за один запуск догружаем пачку,
       а при следующих запусках кэш дополняется. --details 0 — не догружать ничего. */
    const details = {};
    let cardCache = {};
    try {
      const cached = JSON.parse(fs.readFileSync(REWORK_CACHE, 'utf8'));
      if (cached && typeof cached === 'object' && !Array.isArray(cached)) cardCache = cached;
    } catch { /* кэша ещё нет */ }
    for (const it of picked) {
      const key = String(it.id), c = cardCache[key];
      if (c && typeof c === 'object' && String(c.id || '') === key) details[key] = c;
    }
    const detailsArg = args.details === undefined ? 36 : Number(args.details);
    const detailsWanted = Math.max(0, Math.min(picked.length, Number.isFinite(detailsArg) ? Math.floor(detailsArg) : 0));
    const toFetch = picked.filter(it => !details[String(it.id)]).slice(0, detailsWanted);
    let fetched = 0, rateLimited = false;
    for (let i = 0; i < toFetch.length; i++) {
      const it = toFetch[i];
      try {
        const card = await fetchJson(`${base}/${encodeURIComponent(it.id)}`, { 'User-Agent': ua, Accept: 'application/json' });
        if (card && typeof card === 'object' && String(card.id || '') === String(it.id)) {
          details[String(it.id)] = card;
          cardCache[String(it.id)] = card;
          fetched++;
        }
      } catch (err) {
        if (/HTTP 429/.test(err.message)) { rateLimited = true; break; }
        console.error(`Не удалось получить описание вакансии rework.by #${it.id}: ${err.message}`);
      }
      if (i + 1 < toFetch.length) await new Promise(r => setTimeout(r, 250));
    }
    if (fetched > 0) {
      try {
        fs.mkdirSync(path.dirname(REWORK_CACHE), { recursive: true });
        const nowMs = Date.now(), keep = {};
        for (const [key, c] of Object.entries(cardCache)) {
          if (!c || typeof c !== 'object') continue;
          if (c.expires_at && new Date(c.expires_at).getTime() < nowMs) continue;
          keep[key] = c;
        }
        fs.writeFileSync(REWORK_CACHE, JSON.stringify(keep), 'utf8');
      } catch (err) {
        console.error('Не удалось сохранить кэш описаний rework.by: ' + err.message);
      }
    }
    if (rateLimited) console.error('rework.by временно ограничил запросы (лимит 60 за 10 минут). Уже загруженные описания сохранены в кэше — остальные подтянутся при следующем запуске.');
    const withDetails = picked.filter(it => details[String(it.id)]).length;
    console.error(`rework.by: карточек с описанием — ${withDetails} из ${picked.length} (запросов к списку: ${listRequests}, новых карточек: ${fetched}${rateLimited ? ', сработал лимит API' : ''}).`);
    const queryNote = args.query ? `?text=${encodeURIComponent(args.query)}` : '';
    sourceMeta = { id: 'rework', name: 'rework.by', url: base + queryNote };
    items = fromRework({ items: picked }, { sourceId: 'rework', sourceName: 'rework.by', details });
  } else if (source === 'gsz') {
    const ua = args['user-agent'] || DEFAULT_UA;
    const perPage = 50;
    const maxPages = Math.max(1, Math.min(20, Number(args.pages) || 10));
    const searchBase = String(args.url || GSZ_SEARCH_URL).split('?')[0].replace(/\/?$/, '/');
    const list = [];
    const seenHref = new Set();
    for (let page = 1; page <= maxPages; page++) {
      const url = `${searchBase}?${GSZ_SEARCH_QUERY}&paginate_by=${perPage}&sort_by=sort_published_at_desc&page=${page}`;
      let html;
      try {
        html = await fetchText(url, { 'User-Agent': ua, Accept: 'text/html' });
      } catch (err) {
        if (page > 1 && /HTTP 404/.test(err.message)) break;
        throw err;
      }
      const batch = parseGszList(html);
      if (!batch.length) break;
      let added = 0;
      for (const it of batch) {
        if (!it.href || seenHref.has(it.href)) continue;
        seenHref.add(it.href);
        list.push(it);
        added++;
      }
      if (batch.length < perPage || !added) break;
      if (page < maxPages) await new Promise(r => setTimeout(r, 300));
    }
    const details = {};
    let fetched = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const absUrl = safeHttpUrl(it.href, GSZ_BASE + '/');
      if (!absUrl) continue;
      try {
        const html = await fetchText(absUrl, { 'User-Agent': ua, Accept: 'text/html' });
        details[it.href] = parseGszDetail(html);
        fetched++;
      } catch (err) {
        console.error(`Не удалось получить карточку ГСЗ ${absUrl}: ${err.message}`);
      }
      if (i + 1 < list.length) await new Promise(r => setTimeout(r, 170));
    }
    const report = [];
    items = fromGsz({ list, details }, { sourceName: 'gsz.gov.by', report });
    const excluded = report.filter(x => !/дубликат/.test(x.reasons.join(' ')));
    console.error(`gsz.gov.by: в поиске ${list.length}, карточек загружено ${fetched}, отобрано для подростков ${items.length}, отклонено ${excluded.length} (плюс дубликаты: ${report.length - excluded.length}).`);
    for (const x of excluded) {
      const who = x.employer ? ` / ${x.employer}` : '';
      console.error(`  − ${x.title}${who}: ${x.reasons.join(', ')}`);
    }
    sourceMeta = { id: 'gsz', name: 'gsz.gov.by', url: GSZ_SEARCH_URL + '?' + GSZ_SEARCH_QUERY };
  } else if (source === 'xml') {
    if (!args.url && !args.file) throw new Error('Укажи --url или --file для XML-фида');
    const xml = args.file ? fs.readFileSync(path.resolve(args.file), 'utf8') : await fetchText(args.url, { 'User-Agent': args['user-agent'] || DEFAULT_UA });
    const host = args.sourceName || (args.url ? (() => { try { return new URL(args.url).hostname.replace(/^www\./, ''); } catch { return ''; } })() : 'XML-фид');
    sourceMeta = { id: args['source-id'] || 'xml', name: host, url: args.url || args.file };
    items = fromXmlFeed(xml, { sourceId: sourceMeta.id, sourceName: host, baseUrl: args.url });
  } else if (source === 'json') {
    if (!args.url && !args.file) throw new Error('Укажи --url или --file для JSON-фида');
    const payload = args.file ? JSON.parse(fs.readFileSync(path.resolve(args.file), 'utf8')) : await fetchJson(args.url, { 'User-Agent': args['user-agent'] || DEFAULT_UA });
    sourceMeta = { id: args['source-id'] || 'json', name: args.sourceName || 'JSON-фид', url: args.url || args.file };
    items = fromJsonFeed(payload, { sourceId: sourceMeta.id, sourceName: sourceMeta.name, baseUrl: args.url });
  } else {
    throw new Error('Неизвестный источник. Доступны: rabota, rework, gsz, xml, json.');
  }
  const feed = buildFeed(items, [sourceMeta]);
  if (args['dry-run']) { console.log(JSON.stringify(feed, null, 2)); return feed; }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, toJsFile(feed), 'utf8');
  console.log(`Готово: ${feed.items.length} вакансий записано в ${path.relative(ROOT, outFile)} (источник: ${sourceMeta.name || sourceMeta.id || source}).`);
  return feed;
}

if (require.main === module) {
  runCli(process.argv.slice(2)).catch(err => {
    console.error('Не удалось импортировать вакансии: ' + err.message);
    console.error('Проверь доступ к источнику, User-Agent (RABOTA_USER_AGENT) и параметры запуска. Подробности — docs/VACANCY-SOURCES.md.');
    process.exitCode = 1;
  });
}

module.exports = { stripHtml, decodeEntities, safeHttpUrl, guessCategory, formatSalary, extractEmail, extractEmailFromHtml, normalizeItem, fromRabota, fromRework, isExpiredRework, parseGszList, parseGszDetail, parseGszAge, formatGszPay, gszCityFromAddress, fromGsz, fromXmlFeed, fromJsonFeed, buildFeed, toJsFile, parseArgs };
