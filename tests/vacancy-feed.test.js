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
