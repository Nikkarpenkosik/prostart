'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const importer = require('../scripts/import-vacancies.js');

const root = path.join(__dirname, '..');

// 1. В каталоге больше нет выдуманных вакансий.
const jobsSource = fs.readFileSync(path.join(root, 'data', 'jobs.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
assert.match(jobsSource, /jobs:\s*\[\s*\]/, 'В data/jobs.js не должно быть вымышленных вакансий');
assert.doesNotMatch(jobsSource, /job-0\d|moderationQueue/, 'Демо-вакансии и фейковая очередь модерации удалены');
assert.doesNotMatch(appSource, /extraJobs|job-x\d|Кофейня «Зёрна»/, 'Иллюстративные карточки удалены из app.js');
const feedFile = fs.readFileSync(path.join(root, 'data', 'vacancies.js'), 'utf8');
assert.match(feedFile, /window\.VACANCY_FEED\s*=\s*\{/, 'Должен существовать снимок фида data/vacancies.js');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.match(html, /<script[^>]+src="data\/vacancies\.js"/, 'index.html подключает снимок фида вакансий');
assert.match(html, /id="emptyStateTitle"/, 'Пустое состояние каталога объясняет, откуда берутся вакансии');

// 1c. Манифест и превью для закладок/соцсетей: иконки 192/512, OG-картинка и мета-теги.
const manifestPath = path.join(root, 'site.webmanifest');
assert.ok(fs.existsSync(manifestPath), 'site.webmanifest существует');
const webManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(webManifest.short_name, 'ПРОСТАРТ', 'Короткое имя в манифесте');
assert.ok(webManifest.start_url && webManifest.display === 'standalone', 'Манифест задаёт start_url и standalone-режим');
for (const size of ['192x192', '512x512']) {
  const icon = webManifest.icons.find((i) => i.sizes === size);
  assert.ok(icon, `В манифесте есть иконка ${size}`);
  const iconFile = path.join(root, icon.src);
  assert.ok(fs.existsSync(iconFile) && fs.statSync(iconFile).size > 500, `${icon.src} существует и не пуст`);
}
assert.match(html, /rel="manifest"/, 'index.html подключает манифест');
assert.match(html, /content="https:\/\/prostart-brsm\.xyz\/assets\/og-image\.png" property="og:image"/, 'og:image указывает на абсолютный URL');
assert.match(html, /content="summary_large_image" name="twitter:card"/, 'twitter:card для превью ссылки');
assert.equal((html.match(/name="theme-color"/g) || []).length, 1, 'theme-color задан один раз');
assert.ok(fs.existsSync(path.join(root, 'assets', 'og-image.png')) && fs.statSync(path.join(root, 'assets', 'og-image.png')).size > 5000, 'assets/og-image.png существует');
assert.match(appSource, /touchend/, 'Лайтбокс обрабатывает касание (touchend) для iOS/WebKit');
assert.match(appSource, /Array\.isArray\(d\.volunteerCampaigns\)\s*\?\s*d\.volunteerCampaigns\s*:\s*\(seed\.volunteerCampaigns\s*\|\|\s*\[\]\)/, 'Наборы волонтёров берутся из seed, если демо-бэкенд их не прислал');

// 1b. Иконка сайта (favicon) подключена и на сайте, и в админке; файлы существуют.
for (const [pageFile, prefix] of [['index.html', 'assets/'], ['admin/index.html', '../assets/']]) {
  const pageHtml = fs.readFileSync(path.join(root, pageFile), 'utf8');
  for (const icon of ['favicon.ico', 'favicon.svg', 'favicon-32x32.png', 'apple-touch-icon.png']) {
    assert.ok(pageHtml.includes(`${prefix}${icon}`), `${pageFile} подключает ${icon}`);
    const iconFile = path.join(root, 'assets', icon);
    assert.ok(fs.existsSync(iconFile) && fs.statSync(iconFile).size > 100, `assets/${icon} существует и не пуст`);
  }
  assert.match(pageHtml, /rel="icon"/, `${pageFile} содержит rel="icon"`);
  assert.match(pageHtml, /rel="apple-touch-icon"/, `${pageFile} содержит apple-touch-icon`);
}

// 2. Статусы жизненного цикла: в каталог попадают только открытые и не просроченные.
const start = appSource.indexOf('  // VACANCY_PURE_START');
const end = appSource.indexOf('  // VACANCY_PURE_END', start);
assert.ok(start >= 0 && end > start, 'Правила статусов вакансий должны быть доступны для проверки');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(appSource.slice(start, end), ctx);
const now = Date.UTC(2026, 11, 17);
assert.equal(ctx.effectiveStatus({}, now), 'open', 'Без статуса вакансия открыта');
assert.equal(ctx.effectiveStatus({ status: 'filled' }, now), 'filled');
assert.equal(ctx.effectiveStatus({ validUntil: '2026-12-01' }, now), 'expired', 'Просроченная дата скрывает вакансию');
assert.equal(ctx.effectiveStatus({ validUntil: '2027-01-01' }, now), 'open');
assert.equal(ctx.isJobOpen({ status: 'archived' }, now), false);
assert.equal(ctx.isJobOpen({ status: 'open' }, now), true);

// 2b. Возрастной фильтр каталога: только предложения для подростков 14–18 лет.
assert.equal(ctx.isTeenSuitable({}), true, 'Без возраста вакансия не отсекается');
assert.equal(ctx.isTeenSuitable({ minAge: 14, maxAge: null }), true);
assert.equal(ctx.isTeenSuitable({ minAge: 16, maxAge: 18 }), true);
assert.equal(ctx.isTeenSuitable({ minAge: 18, maxAge: null }), true, '«С 18 лет» подходит 18-летним');
assert.equal(ctx.isTeenSuitable({ minAge: 19, maxAge: null }), false, '«С 19 лет» не для подростков');
assert.equal(ctx.isTeenSuitable({ minAge: 12, maxAge: 13 }), false, '«До 13 лет» не для 14–18');
assert.equal(ctx.isTeenSuitable({ minAge: 18, maxAge: 16 }), false, 'Противоречивые границы отсекаются');
assert.equal(ctx.matchesAge({ minAge: 16, maxAge: 18 }, 15), false);
assert.equal(ctx.matchesAge({ minAge: 16, maxAge: 18 }, 16), true);
assert.equal(ctx.matchesAge({ minAge: 16, maxAge: 18 }, 18), true);
assert.equal(ctx.matchesAge({ minAge: 16, maxAge: 18 }, 19), false);
assert.equal(ctx.matchesAge({ minAge: 14, maxAge: 16 }, 17), false, 'Верхняя граница maxAge учитывается');
assert.equal(ctx.matchesAge({ minAge: 16, maxAge: null }, 18), true, '«С 16 лет» не отсекается для 18-летних');
assert.equal(ctx.matchesAge({ minAge: 16 }, 0), true, 'Пустой возраст — без ограничения');
assert.match(appSource, /isTeenSuitable\(j\)&&matchesAge\(j,age\)/, 'Каталог применяет фильтр 14–18 и обе границы возраста');

// 2c. Карта Беларуси: регион вакансии определяется по городу или адресу, Минск отделён от области.
assert.equal(ctx.jobRegion({ city: 'Минск' }), 'minsk-city', 'Минск — отдельный город');
assert.equal(ctx.jobRegion({ city: 'Минский район' }), 'minsk-region', 'Минский район относится к Минской области');
assert.equal(ctx.jobRegion({ city: 'Барановичи' }), 'brest');
assert.equal(ctx.jobRegion({ city: 'Лепельский район' }), 'vitebsk');
assert.equal(ctx.jobRegion({ city: 'Молодечненский район' }), 'minsk-region');
assert.equal(ctx.jobRegion({ city: 'Гомель' }), 'gomel');
assert.equal(ctx.jobRegion({ city: 'Гродно' }), 'grodno');
assert.equal(ctx.jobRegion({ city: 'Могилев' }), 'mogilev');
assert.equal(ctx.jobRegion({ city: 'Неизвестный город', description: 'Адрес: обл. Витебская, г. Полоцк' }), 'vitebsk', 'Регион берётся из адреса, если город не распознан');
assert.equal(ctx.jobRegion({ city: 'Беларусь', description: 'Адрес: г. Минск, ул. Пример' }), 'minsk-city', 'Минск определяется и по адресу');
assert.equal(ctx.jobRegion({ city: 'Беларусь' }), '', 'Неизвестная локация не приписывается к региону');
const mapDataPath = path.join(root, 'data', 'belarus-regions.js');
assert.ok(fs.existsSync(mapDataPath), 'Данные карты Беларуси должны существовать');
const mapSandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(mapDataPath, 'utf8'), mapSandbox);
const regionMapData = mapSandbox.window.BELARUS_REGIONS;
assert.equal(regionMapData.order.length, 7, 'На карте шесть областей и Минск');
for (const key of regionMapData.order) {
  const region = regionMapData.regions[key];
  assert.ok(region && region.name && region.short, `У региона ${key} есть название`);
  assert.ok((region.path && /^M/.test(region.path)) || region.point, `У региона ${key} есть контур или точка`);
}
assert.ok(html.includes('src="data/belarus-regions.js"'), 'index.html подключает данные карты Беларуси');
assert.ok(html.includes('id="belarusRegionMap"'), 'На странице есть карта Беларуси');
assert.ok(html.includes('id="regionList"'), 'На странице есть список регионов');
assert.match(appSource, /jobRegion\(j\)===region/, 'Каталог фильтрует вакансии по выбранному региону');
assert.match(appSource, /renderRegionMap\(list\)/, 'Карта обновляется вместе с подборкой вакансий');
// 2d. Анимации выбора региона: тактильный отклик, мягкая смена подписи и лесенка карточек.
assert.match(appSource, /is-pressed/, 'Карта показывает нажатие области до отпускания');
assert.match(appSource, /status\.animate\(/, 'Подпись выбранного региона плавно сменяется');
const motionSource = fs.readFileSync(path.join(root, 'motion.js'), 'utf8');
assert.match(motionSource, /function registerNodes\(nodes\)/, 'Появившиеся карточки получают общую очередь появления');
assert.match(motionSource, /registerNodes\(nodes\);\s*\}\);\s*mutations\.observe/, 'MutationObserver запускает лесенку для всей пачки карточек');
const mapCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
assert.match(mapCss, /@keyframes region-selected-settle/, 'Выбранный регион мягко «оседает» на карте');
assert.match(mapCss, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\.region-group\.is-selected \.region-label\s*\{[^}]*animation:\s*none/s, 'Reduced motion отключает анимацию выбранного региона');
assert.match(mapCss, /html\[data-effects="off"\] \.region-group\.is-selected \.region-label\s*\{\s*animation:\s*none/, 'Режим без эффектов отключает анимацию карты');
const settleCss = fs.readFileSync(path.join(root, 'winter.css'), 'utf8');
assert.match(settleCss, /\.jobs-grid \.motion-reveal\.is-visible\s*\{[^}]*animation:\s*prostart-card-settle/s, 'Карточки вакансий появляются коротким подъёмом');
assert.match(settleCss, /@keyframes prostart-card-settle/, 'У карточек вакансий своя мягкая анимация');

// Снимок фида не должен содержать вакансий вне диапазона 14–18 лет.
const feedSandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'data', 'vacancies.js'), 'utf8'), feedSandbox);
const feedItems = (feedSandbox.window.VACANCY_FEED || {}).items || [];
assert.ok(feedItems.length > 0, 'Снимок фида не пуст');
for (const item of feedItems) {
  assert.equal(ctx.isTeenSuitable(item), true, `Вакансия ${item.id} (${item.title}) должна подходить подросткам 14–18 лет`);
  assert.ok(ctx.jobRegion(item), `У вакансии ${item.id} (${item.city}) должен определяться регион для карты`);
}

// 3. Адаптер rabota.by (формат API hh.ru).
const rabota = importer.fromRabota({
  items: [
    {
      id: 777, name: 'Стажёр-аналитик', archived: false,
      employer: { name: 'ООО «Пример»' }, area: { name: 'Минск' },
      salary: { from: 800, to: 1200, currency: 'BYN' },
      schedule: { name: 'Гибкий график' },
      snippet: { responsibility: 'Сбор <b>данных</b> и отчёты', requirement: 'Excel, внимательность' },
      alternate_url: 'https://rabota.by/vacancy/777', published_at: '2026-12-10T09:00:00+0300'
    },
    { id: 778, name: 'Архивная', archived: true, alternate_url: 'https://rabota.by/vacancy/778' },
    { id: 779, name: 'Курьер', salary: null, alternate_url: 'javascript:alert(1)' }
  ]
});
assert.equal(rabota.length, 2, 'Архивные вакансии источника не импортируются');
assert.equal(rabota[0].id, 'rabota-777');
assert.equal(rabota[0].title, 'Стажёр-аналитик');
assert.equal(rabota[0].employer, 'ООО «Пример»');
assert.equal(rabota[0].city, 'Минск');
assert.equal(rabota[0].pay, 'от 800 до 1200 BYN');
assert.equal(rabota[0].sourceName, 'rabota.by');
assert.equal(rabota[0].sourceUrl, 'https://rabota.by/vacancy/777');
assert.equal(rabota[0].short, 'Сбор данных и отчёты');
assert.ok(!/<b>/.test(rabota[0].description), 'HTML из описания вырезан');
assert.equal(rabota[1].sourceUrl, '', 'Ссылка с javascript: отклоняется');
assert.equal(rabota[1].pay, 'Оплата по договорённости');
assert.equal(rabota[1].status, 'open');

// 3b. Адаптер rework.by (публичный API v2).
const rework = importer.fromRework({
  items: [
    {
      id: 35356, name: 'Машинист крана автомобильного', alternate_url: 'https://rework.by/job/35356/mashinist-krana-avtomobilnogo',
      published_at: '2026-12-14T15:28:04+00:00', expires_at: '2027-01-13T15:28:14+00:00', archived: false,
      salary: { from: 2600, to: 3000, currency: 'BYN', type: { id: 'type_1', name: 'в месяц' } },
      location: { region: { name: 'Брестская' }, city: { name: 'Брест' } }, area: { name: 'Брест' },
      employer: { id: 5742, name: 'Дробот ООО' }, employment: { id: 176, name: 'Полный день' }
    },
    {
      id: 35317, name: 'Директор сельскохозяйственного предприятия', alternate_url: 'https://rework.by/job/35317/direktor',
      published_at: '2026-12-11T09:52:06+00:00', archived: false,
      salary: { from: 7100, to: null, currency: 'BYN', type: { name: 'в месяц' } },
      location: { region: { name: 'Витебская' }, city: { name: 'Шарковщина' } }, area: { name: 'Шарковщина' },
      employer: { name: 'ОАО Жвиранка' }, employment: { name: 'Полный день' }
    },
    { id: 35318, name: 'Архивная', archived: true, alternate_url: 'https://rework.by/job/35318/arhiv' },
    { id: 35319, name: 'Без зарплаты', archived: false, alternate_url: 'https://rework.by/job/35319/nosalary', salary: null, area: null, location: null },
    { id: 35320, name: 'Просроченная', archived: false, expires_at: '2026-12-01T00:00:00+03:00', alternate_url: 'https://rework.by/job/35320/expired' }
  ]
}, {
  now: '2026-12-17T00:00:00Z',
  details: {
    35356: {
      id: 35356, description: '<p><strong>Обязанности</strong>:</p><ul><li>Управление краном</li></ul>',
      sectors: [{ id: 169, name: 'Строительство, проектирование, недвижимость' }],
      experience: { id: '3-6-years', name: 'От 3 до 6 лет' }, skills: [{ id: 267, name: 'Управление техникой' }]
    }
  }
});
assert.equal(rework.length, 3, 'Архивные и просроченные вакансии rework.by не импортируются');
assert.equal(importer.isExpiredRework({ expires_at: '2026-12-01T00:00:00+03:00' }, Date.parse('2026-12-17T00:00:00Z')), true);
assert.equal(importer.isExpiredRework({ expires_at: '2027-01-13T15:28:14+00:00' }, Date.parse('2026-12-17T00:00:00Z')), false);
assert.equal(importer.isExpiredRework({}, Date.now()), false);
assert.equal(rework[0].id, 'rework-35356');
assert.equal(rework[0].sourceId, 'rework');
assert.equal(rework[0].sourceName, 'rework.by');
assert.equal(rework[0].sourceUrl, 'https://rework.by/job/35356/mashinist-krana-avtomobilnogo');
assert.equal(rework[0].employer, 'Дробот ООО');
assert.equal(rework[0].city, 'Брест');
assert.equal(rework[0].pay, 'от 2600 до 3000 BYN в месяц');
assert.equal(rework[0].schedule, 'Полный день');
assert.equal(rework[0].validUntil, '2027-01-13T15:28:14+00:00');
assert.equal(rework[0].publishedAt, '2026-12-14T15:28:04+00:00');
assert.equal(rework[0].category, 'Строительство');
assert.ok(rework[0].short.length <= 221 && !/<[^>]+>/.test(rework[0].short) && /Обязанности/.test(rework[0].short), 'Краткое описание берётся из карточки без HTML');
assert.match(rework[0].description, /Управление краном/);
assert.deepEqual(rework[0].requirements, ['Опыт: От 3 до 6 лет', 'Управление техникой']);
assert.equal(rework[0].status, 'open');
assert.equal(rework[1].pay, 'от 7100 BYN в месяц');
assert.equal(rework[1].category, 'Сельское хозяйство', 'Без подробной карточки категория определяется по названию');
assert.equal(rework[2].category, 'Разное');
assert.equal(rework[2].pay, 'Оплата по договорённости');
assert.equal(rework[2].city, 'Беларусь');
assert.ok(rework[2].short.length > 0 && /карточке источника/.test(rework[2].short), 'Без описания остаётся честная подсказка');
assert.equal(rework[2].external, true);
assert.equal(importer.formatSalary({ from: 2600, to: 3000, currency: 'BYN', type: { name: 'в месяц' } }), 'от 2600 до 3000 BYN в месяц');
assert.equal(importer.formatSalary({ from: 1000, currency: 'BYN', type: { name: 'за смену' } }), 'от 1000 BYN за смену');

// 3c. Адаптер gsz.gov.by: временная занятость учащейся молодёжи и отбор подходящих подросткам.
const gszListHtml = `
<div class="job-card-wrap"><div class="job-block">
  <h4 class="job-title">
    <a href="/registration/vacancy/u-1/" title="Официант">Официант</a>
  </h4>
  <span class="salary">от 1100 до 1300 руб.</span>
  <ul><li class="org w-100"><a href="/registration/employer/1/">ОАО «Гостиница»</a></li></ul>
  <span class="address">г. Гродно, ул. Пример, 1</span>
</div></div>`;
const gszListParsed = importer.parseGszList(gszListHtml);
assert.equal(gszListParsed.length, 1);
assert.equal(gszListParsed[0].href, '/registration/vacancy/u-1/');
assert.equal(gszListParsed[0].title, 'Официант');
assert.equal(gszListParsed[0].employer, 'ОАО «Гостиница»');
assert.equal(gszListParsed[0].salary, 'от 1100 до 1300 руб.');
assert.equal(gszListParsed[0].address, 'г. Гродно, ул. Пример, 1');

function gszDetailFixture(title, employer, rows, extraHtml = '') {
  const rowHtml = rows.map(([k, v]) => `<div class="row"><div class="col-6 col-lg-5 detail-head"><p>${k}</p></div><div class="col-6 col-lg-7 detail-body"><p>${v}</p></div></div>`).join('\n');
  return `<html><body><h1>${title}</h1><h2><b>Сведения о нанимателе</b></h2><div class="row"><div class="col-lg-12"><p>${employer}</p></div></div>${rowHtml}${extraHtml}</body></html>`;
}
const gszAgeKey = 'Для учащейся молодежи в рамках временной занятости';
const gszDetail = importer.parseGszDetail(gszDetailFixture('Официант', 'ОАО «Гостиница»', [
  [gszAgeKey, 'с 16 до 18 лет'],
  ['Режим рабочего времени', 'Одна смена'],
  ['Образование', 'Общее среднее'],
  ['Заработная плата', '1100,00– 1300,00 руб.'],
  ['Обязанности', 'Обслуживание посетителей<br>Приём заказов'],
  ['Требования', 'Коммуникабельность; аккуратность'],
  ['Сфера деятельности', 'Туризм, гостиницы, рестораны'],
  ['Адрес рабочего места', 'г. Гродно, ул. Пример, 1']
]));
assert.equal(gszDetail.h1, 'Официант');
assert.equal(gszDetail.employer, 'ОАО «Гостиница»');
assert.ok(gszDetail.rows.some(r => r[0] === gszAgeKey && r[1] === 'с 16 до 18 лет'));
assert.match(gszDetail.rows.find(r => r[0] === 'Обязанности')[1], /Обслуживание посетителей\nПриём заказов/);
assert.equal(gszDetail.contactEmail, '', 'Без почты в карточке contactEmail не добавляется');
const gszDetailWithEmail = importer.parseGszDetail(gszDetailFixture('Официант', 'ОАО «Гостиница»', [
  [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена']
], '<h2>Контактное лицо по вакансии</h2><div class="row"><div class="col-6"><p>E-mail</p></div><div class="col-6"><a href="mailto:mmz.servis@mmz.by">mmz.servis@mmz.by</a></div></div>'));
assert.equal(gszDetailWithEmail.contactEmail, 'mmz.servis@mmz.by', 'Email работодателя берётся из mailto:-ссылки карточки ГСЗ');
assert.equal(importer.parseGszDetail('<p>E-mail: HR@Example.by</p>').contactEmail, 'hr@example.by', 'Email берётся и из строки «E-mail»');
assert.equal(importer.parseGszDetail('<p>E-mail: not-an-email</p>').contactEmail, '');
assert.equal(importer.extractEmail('mailto:Test@Example.by?subject=Hi'), 'test@example.by');
assert.equal(importer.normalizeItem({ title: 'Курьер', contactEmail: 'Boss@Example.by' }).contactEmail, 'boss@example.by');
assert.equal(importer.normalizeItem({ title: 'Курьер', contactEmail: 'плохо' }).contactEmail, undefined);
const gszDetailMail = { ...gszDetail, contactEmail: 'mmz.servis@mmz.by' };

const gszList = [
  { href: '/registration/vacancy/u-1/', title: 'Официант', employer: 'Откликнуться', salary: '' },
  { href: '/registration/vacancy/u-2/', title: 'Уборщик помещений', salary: '858,00 руб.' },
  { href: '/registration/vacancy/u-3/', title: 'Каменщик' },
  { href: '/registration/vacancy/u-4/', title: 'Повар' },
  { href: '/registration/vacancy/u-5/', title: 'Продавец' },
  { href: '/registration/vacancy/u-6/', title: 'Официант', salary: 'от 1000 до 1200 руб.' },
  { href: '/registration/vacancy/u-7/', title: 'Бариста' },
  { href: '/registration/vacancy/u-8/', title: 'Уборщик помещений' },
  { href: '/registration/vacancy/u-9/', title: 'Курьер' },
  { href: '/registration/vacancy/u-10/', title: 'Подсобный рабочий' },
  { href: '/registration/vacancy/u-11/', title: 'Официант', salary: 'от 1100 до 1300 руб.' },
  { href: '/registration/vacancy/u-12/', title: 'Уборщик помещений' },
  { href: '/registration/vacancy/u-13/', title: 'Дворник' }
];
const gszDetails = {
  '/registration/vacancy/u-1/': gszDetailMail,
  '/registration/vacancy/u-2/': importer.parseGszDetail(gszDetailFixture('Уборщик помещений', 'Детский центр', [
    [gszAgeKey, 'с 14 до 16 лет'],
    ['Режим рабочего времени', 'Одна смена'],
    ['Образование', 'Общее базовое'],
    ['Заработная плата', '858,00 руб.'],
    ['Сфера деятельности', 'ЖКХ, эксплуатация'],
    ['Адрес рабочего места', 'обл. Минская, р-н Борисовский, г. Борисов, ул. Ленина, 1']
  ])),
  '/registration/vacancy/u-3/': importer.parseGszDetail(gszDetailFixture('Каменщик', 'Стройтрест', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Общее среднее']
  ])),
  '/registration/vacancy/u-4/': importer.parseGszDetail(gszDetailFixture('Повар', 'Кафе', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Профессионально-техническое']
  ])),
  '/registration/vacancy/u-5/': importer.parseGszDetail(gszDetailFixture('Продавец', 'Магазин', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Общее среднее'], ['Наличие опыта работы от (лет)', '1']
  ])),
  '/registration/vacancy/u-6/': importer.parseGszDetail(gszDetailFixture('Официант', 'Ресторан', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Общее среднее'], ['Условия', 'Сменный график 2/2']
  ])),
  '/registration/vacancy/u-7/': importer.parseGszDetail(gszDetailFixture('Бариста', 'Кофейня', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Две смены'], ['Образование', 'Общее базовое']
  ])),
  '/registration/vacancy/u-8/': importer.parseGszDetail(gszDetailFixture('Уборщик помещений', 'Школа', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Одна смена'], ['Дополнительная информация', 'Кандидат уже подобран']
  ])),
  '/registration/vacancy/u-9/': importer.parseGszDetail(gszDetailFixture('Курьер', 'Доставка', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Гибкий график'], ['Наличие личного автомобиля', 'Да']
  ])),
  '/registration/vacancy/u-10/': importer.parseGszDetail(gszDetailFixture('Подсобный рабочий', 'Больница', [
    [gszAgeKey, 'с 16 до 18 лет'], ['Режим рабочего времени', 'Гибкий график'], ['Сфера деятельности', 'Здравоохранение']
  ])),
  '/registration/vacancy/u-11/': gszDetail,
  '/registration/vacancy/u-12/': importer.parseGszDetail(gszDetailFixture('Уборщик помещений', 'Офис', [
    ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Общее базовое']
  ])),
  '/registration/vacancy/u-13/': importer.parseGszDetail(gszDetailFixture('Дворник', 'ЖЭУ', [
    [gszAgeKey, 'с 14 до 16 лет, с 16 до 18 лет, старше 18 лет'],
    ['Режим рабочего времени', 'Одна смена'], ['Образование', 'Общее базовое'],
    ['Заработная плата', 'от 550 до 600 руб.'],
    ['Сфера деятельности', 'ЖКХ, эксплуатация'],
    ['Адрес рабочего места', 'Минский р-н, аг.Ратомка, ул. Корицкого, 136']
  ]))
};
const gszReport = [];
const gszItems = importer.fromGsz({ list: gszList, details: gszDetails }, { report: gszReport });
assert.equal(gszItems.length, 3, 'В фид попадают только подходящие подросткам вакансии без дублей');
const gszWaitress = gszItems.find(x => x.id === 'gsz-u-1');
assert.ok(gszWaitress, 'Официант 16–18 лет проходит отбор');
assert.equal(gszWaitress.title, 'Официант');
assert.equal(gszWaitress.employer, 'ОАО «Гостиница»', 'Наниматель берётся из карточки, а не из списка');
assert.equal(gszWaitress.city, 'Гродно');
assert.equal(gszWaitress.category, 'Сервис');
assert.equal(gszWaitress.pay, 'от 1100 до 1300 руб.');
assert.equal(gszWaitress.schedule, 'Одна смена');
assert.equal(gszWaitress.ageLabel, 'с 16 до 18 лет');
assert.equal(gszWaitress.minAge, 16);
assert.equal(gszWaitress.maxAge, 18);
assert.equal(gszWaitress.teenFriendly, true);
assert.equal(gszWaitress.tag, 'Для подростков');
assert.equal(gszWaitress.sourceId, 'gsz');
assert.equal(gszWaitress.sourceName, 'gsz.gov.by');
assert.equal(gszWaitress.sourceUrl, 'https://gsz.gov.by/registration/vacancy/u-1/');
assert.equal(gszWaitress.gszUrl, 'https://gsz.gov.by/registration/vacancy/u-1/');
assert.equal(gszWaitress.contactEmail, 'mmz.servis@mmz.by', 'Email работодателя из карточки попадает в фид');
assert.equal(gszWaitress.external, true);
assert.equal(gszWaitress.status, 'open');
assert.ok(gszWaitress.requirements.includes('Возраст: с 16 до 18 лет'));
assert.ok(gszWaitress.requirements.includes('Образование: Общее среднее'));
assert.match(gszWaitress.description, /Обязанности: Обслуживание посетителей/);
assert.match(gszWaitress.short, /Обслуживание посетителей/);
const gszCleaner14 = gszItems.find(x => x.id === 'gsz-u-2');
assert.equal(gszCleaner14.contactEmail, undefined, 'Без почты в карточке поле не добавляется');
assert.equal(gszCleaner14.city, 'Борисов');
assert.equal(gszCleaner14.ageLabel, 'с 14 до 16 лет');
assert.equal(gszCleaner14.minAge, 14);
assert.equal(gszCleaner14.maxAge, 16);
assert.equal(gszCleaner14.pay, '858 руб.');
assert.equal(gszCleaner14.category, 'Сервис');
const gszDvornik = gszItems.find(x => x.id === 'gsz-u-13');
assert.equal(gszDvornik.city, 'Ратомка');
assert.equal(gszDvornik.ageLabel, 'с 14 лет', 'Если есть и 14–16, и 16–18, и 18+, минимальный возраст 14');
assert.equal(gszDvornik.minAge, 14);
assert.equal(gszDvornik.maxAge, undefined);
assert.ok(!gszItems.some(x => x.id === 'gsz-u-11'), 'Одинаковые вакансии работодателя в одном городе не дублируются');
const gszExcluded = id => gszReport.find(x => x.id === id) || { reasons: [] };
assert.ok(gszExcluded('gsz-u-3').reasons.some(r => /тяжёлая/.test(r)), 'Каменщик не подходит подросткам');
assert.ok(gszExcluded('gsz-u-4').reasons.includes('нужно спецобразование'));
assert.ok(gszExcluded('gsz-u-5').reasons.includes('нужен опыт работы'));
assert.ok(gszExcluded('gsz-u-6').reasons.includes('длинные смены'));
assert.ok(gszExcluded('gsz-u-7').reasons.includes('сменный график'));
assert.ok(gszExcluded('gsz-u-8').reasons.includes('кандидат уже подобран'));
assert.ok(gszExcluded('gsz-u-9').reasons.includes('нужен личный автомобиль'));
assert.ok(gszExcluded('gsz-u-10').reasons.length > 0, 'Неконкретный подсобный рабочий вне сельского хозяйства отсеивается');
assert.ok(gszExcluded('gsz-u-12').reasons.includes('возраст'));
assert.deepEqual(importer.parseGszAge('с 16 до 18 лет, старше 18 лет'), { minAge: 16, maxAge: null, ageLabel: 'с 16 лет' });
assert.deepEqual(importer.parseGszAge('с 14 до 16 лет, с 16 до 18 лет, старше 18 лет'), { minAge: 14, maxAge: null, ageLabel: 'с 14 лет' });
assert.deepEqual(importer.parseGszAge('с 14 до 16 лет, с 16 до 18 лет'), { minAge: 14, maxAge: 18, ageLabel: 'с 14 до 18 лет' });
assert.deepEqual(importer.parseGszAge(''), { minAge: null, maxAge: null, ageLabel: '' });
assert.equal(importer.formatGszPay('860,00– 1200,00 руб.'), 'от 860 до 1200 руб.');
assert.equal(importer.formatGszPay('858,00 руб.'), '858 руб.');
assert.equal(importer.formatGszPay(''), 'Оплата по договорённости');
assert.equal(importer.gszCityFromAddress('г. Минск, р-н Партизанский, ул. Захарова, 42'), 'Минск');
assert.equal(importer.gszCityFromAddress('обл. Брестская, г. Барановичи, ул. Советская, 59'), 'Барановичи');
assert.equal(importer.gszCityFromAddress('Минский р-н, аг.Ратомка, ул. Корицкого, 136'), 'Ратомка');
assert.equal(importer.gszCityFromAddress('р-н Лепельский, с/с Боровский, д. Боровка'), 'Лепельский район');
assert.equal(importer.gszCityFromAddress('обл. Минская, р-н Молодечненский, гп. Радошковичи, ул. Советская, 35'), 'Радошковичи');

// 4. XML/RSS фид.
const xml = `<?xml version="1.0"?><rss><channel>
  <item><title><![CDATA[Помощник в кофейне]]></title><link>https://partner.by/jobs/1</link>
    <description><![CDATA[<p>Обслуживание гостей &amp; порядок в зале</p>]]></description>
    <company>Кофейня «Утро»</company><city>Гомель</city><salary>от 8 BYN/час</salary>
    <category>Сервис</category><guid>a-1</guid><pubDate>2026-12-12</pubDate></item>
  <item><title>Оператор склада</title><link>https://partner.by/jobs/2</link><description>Сборка заказов</description><expires>2026-12-01</expires></item>
  <item><title>Без названия</title><link>https://partner.by/jobs/3</link></item>
  <item><title></title><link>https://partner.by/jobs/4</link></item>
</channel></rss>`;
const xmlItems = importer.fromXmlFeed(xml, { sourceId: 'partner', sourceName: 'partner.by', baseUrl: 'https://partner.by/rss.xml' });
assert.equal(xmlItems.length, 3, 'Запись с пустым названием пропускается');
assert.equal(xmlItems[2].title, 'Без названия', 'Осмысленный заголовок сохраняется как есть');
assert.equal(xmlItems[0].id, 'partner-a-1');
assert.equal(xmlItems[0].title, 'Помощник в кофейне');
assert.equal(xmlItems[0].employer, 'Кофейня «Утро»');
assert.equal(xmlItems[0].city, 'Гомель');
assert.equal(xmlItems[0].description, 'Обслуживание гостей & порядок в зале');
assert.equal(xmlItems[0].sourceUrl, 'https://partner.by/jobs/1');
assert.equal(xmlItems[0].category, 'Сервис');
assert.equal(xmlItems[1].validUntil, '2026-12-01');
assert.equal(xmlItems[1].sourceName, 'partner.by');

// 5. JSON-фид и сборка файла.
const jsonItems = importer.fromJsonFeed({ items: [{ title: 'Курьер', link: 'https://example.by/v/1', salary: '900 BYN' }] }, { sourceId: 'own', sourceName: 'Example', baseUrl: 'https://example.by/' });
assert.equal(jsonItems.length, 1);
assert.equal(jsonItems[0].sourceUrl, 'https://example.by/v/1');
const feed = importer.buildFeed([...rabota, ...xmlItems, ...jsonItems, ...xmlItems], [{ id: 'test', name: 'Test' }], new Date('2026-12-17T00:00:00Z'));
assert.equal(feed.items.length, 6, 'Дубликаты по id отбрасываются');
assert.equal(feed.sources[0].name, 'Test');
const output = importer.toJsFile(feed);
assert.match(output, /window\.VACANCY_FEED = \{/);
assert.match(output, /"generatedAt": "2026-12-17T00:00:00.000Z"/);
assert.ok(!/<\/script/i.test(output), 'Сгенерированный JS безопасно подключать как внешний файл');
const sandbox = { window: {} };
vm.runInNewContext(output, sandbox);
assert.equal(sandbox.window.VACANCY_FEED.items.length, 6);

// 6. Форматирование зарплаты.
assert.equal(importer.formatSalary({ from: 500, currency: 'BYN' }), 'от 500 BYN');
assert.equal(importer.formatSalary({ to: 900, currency: 'BYN' }), 'до 900 BYN');
assert.equal(importer.formatSalary({ from: 900, to: 900, currency: 'BYN' }), 'от 900 BYN');
assert.equal(importer.formatSalary(null), 'Оплата по договорённости');

console.log('PASS: импорт реальных вакансий, честный каталог и статусы жизненного цикла');
