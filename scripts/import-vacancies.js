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
  ['Сервис', /(официант|бариста|бармен|кофейн|ресторан|кафе|администратор|хостес|уборк|уборщ|клининг|дворник|мойщик|горничн|повар|кондитер|фестивал|мероприят|помощник|оператор пункта|пункт выдачи|маникюр|педикюр|парикмахер|визажист|косметолог|массаж)/i],
  ['Сельское хозяйство', /(сельск|агро|теплиц|ферм|урожа|растениевод|животновод|осеменен|молочно|зоотехник)/i],
  ['Строительство', /(строит|каменщ|бетонщ|монтажник|монтаж\w* (?:металл|конструкц|оборудован)|сварщ|маляр|штукатур|плиточн|кровельщ|электромонт|электромонтаж|сантехник|жестянщ|рихтовщ|кузовщ|арматурщ|прораб|стропальщ|геодезист|проектировщ|дорожн\w* рабоч)/i],
  ['Производство', /(производств|завод|оператор линии|котельной|слесар|станочник|токар|фрезеров|штампов|швея|швейн|пищев|формовщик|наладчик|аппаратчик|сборщик|распиловщик|рабочий|инженер|технолог|энергетик|механ|электродиспетчер|мастер службы|литейщ)/i],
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
  return {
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
    throw new Error('Неизвестный источник. Доступны: rabota, rework, xml, json.');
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

module.exports = { stripHtml, decodeEntities, safeHttpUrl, guessCategory, formatSalary, normalizeItem, fromRabota, fromRework, isExpiredRework, fromXmlFeed, fromJsonFeed, buildFeed, toJsFile, parseArgs };
