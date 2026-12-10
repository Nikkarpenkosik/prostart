'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('  // NEWS_FEED_START');
const end = source.indexOf('  // NEWS_FEED_END', start);
assert.ok(start >= 0 && end > start, 'В app.js должны быть функции смешанной ленты');

const context = {
  $: () => ({ innerHTML: '' }),
  esc: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  safeHref: value => /^https?:\/\//i.test(value || '') ? value : '#'
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

const external = [
  { id: 'n1', title: 'Новость <script>alert(1)</script>', summary: 'Проверенное описание', publishedAt: '2026-12-07', dateLabel: '7 декабря 2026', sourceName: 'БелТА', url: 'https://example.com/one' },
  { id: 'n2', title: 'Вторая новость', summary: 'Описание', publishedAt: '2026-12-04', dateLabel: '4 декабря 2026', sourceName: 'БелТА', url: 'https://example.com/two' },
  { id: 'n3', title: 'Третья новость', summary: 'Описание', publishedAt: '2026-12-03', dateLabel: '3 декабря 2026', sourceName: 'БелТА', url: 'https://example.com/three' }
];
const campaigns = [{ id: 'c1', title: 'Реальный набор', organization: 'Организация', city: 'Минск' }];
const gallery = [
  { id: 'g1', name: 'Отряд один', school: 'Учреждение образования', city: 'Гомель' },
  { id: 'g2', name: 'Отряд два', school: 'Другое учреждение', city: 'Витебск' },
  { id: 'g3', name: 'Лишний отряд', school: 'Не должно попасть', city: 'Брест' }
];
const items = context.buildNewsItems(external, campaigns, gallery);
assert.equal(items.length, 6, 'Лента ограничена шестью материалами');
assert.equal((context.newsCardsHtml(items, 'news').match(/class="news-card"/g) || []).length, 3);
assert.equal((context.newsCardsHtml(items, 'site').match(/class="news-card"/g) || []).length, 3);
const all = context.newsCardsHtml(items, 'all');
assert.match(all, /data-nav="volunteer-campaigns"/);
assert.match(all, /data-nav="activity"/);
assert.ok(!all.includes('<script>'), 'Заголовок выводится как текст');
assert.ok(all.includes('&lt;script&gt;'), 'HTML в заголовке экранируется');
assert.ok(!all.includes('href="javascript:'), 'Исполняемые ссылки запрещены');
assert.equal((all.match(/rel="noopener noreferrer"/g) || []).length, 3, 'Все внешние ссылки изолированы');
assert.ok(!context.newsCardsHtml(items, 'site').includes('<time'), 'Для материалов сайта даты не выдумываются');

const unsafe = context.newsCardsHtml([{ kind: 'news', external: true, title: 'Опасная ссылка', summary: '', sourceName: 'Тест', url: 'javascript:alert(1)' }], 'all');
assert.equal(unsafe, '', 'Внешний материал с небезопасным URL не выводится');
assert.ok(!unsafe.includes('data-nav="undefined"'));
assert.match(context.newsCardsHtml([], 'all'), /news-empty/);
console.log('PASS: смешанная лента, фильтры, ссылки и экранирование');
