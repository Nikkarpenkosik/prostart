'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('  function renderActivityGallery(items){');
const end = source.indexOf('\n  // «Спросить у ИИ»', start);
assert.ok(start >= 0 && end > start, 'В app.js должны быть функции вывода карточек');
const boxes = {};
const context = {
  $: selector => (boxes[selector] ||= { innerHTML: '' }),
  esc: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  safeHref: value => /^https?:\/\//i.test(value || '') ? value : '#',
  plural: (number, forms) => forms[number === 1 ? 0 : 1]
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

context.renderActivityGallery([{
  image: 'assets/squads/test.webp', kind: 'Студенческий отряд', name: 'Тестовый отряд',
  school: 'Тестовый университет', city: 'Минск', source: 'https://example.com/student-source'
}]);
const gallery = boxes['#activityGallery'].innerHTML;
assert.match(gallery, /<a class="content-source" href="https:\/\/example\.com\/student-source" target="_blank" rel="noopener noreferrer">Источник ↗<\/a>/,
  'У фото студотряда должна быть безопасная ссылка на источник');

context.renderVolunteerSquads([{
  abbr: 'ТЕСТ', city: 'Витебск', title: 'Тестовые волонтёры', school: 'Тестовый университет',
  count: 0, description: '', actions: [], photos: [], source: 'https://example.com/volunteer-source'
}]);
const volunteers = boxes['#volunteerList'].innerHTML;
assert.match(volunteers, /<a class="content-source" href="https:\/\/example\.com\/volunteer-source" target="_blank" rel="noopener noreferrer">Источник ↗<\/a>/,
  'У карточки волонтёров должна быть безопасная ссылка на источник');
assert.equal(typeof context.renderVolunteerCampaigns, 'function', 'Должен существовать вывод актуальных наборов');
context.renderVolunteerCampaigns([{
  title: 'Набор <script>alert(1)</script>', organization: 'Белорусский Красный Крест', city: 'Гомельская область',
  description: 'Официально опубликованный набор в команду реагирования на чрезвычайные ситуации.',
  benefits: ['Дружное сообщество', 'Знания и опыт в сфере ЧС', 'Значимость личной помощи'],
  phone: '+375 (23) 256-85-71', source: 'https://redcross-gomel.by/news/hotite-delat-mir-dobree-i-bezopasnee/',
  image: 'assets/volunteers/redcross-emergency-response.webp'
}]);
const campaigns = boxes['#volunteerCampaignList'].innerHTML;
assert.ok(!campaigns.includes('<script>'), 'Название набора должно выводиться как текст');
assert.match(campaigns, /Набор &lt;script&gt;/);
assert.match(campaigns, /href="tel:\+375232568571"/);
assert.match(campaigns, /href="https:\/\/redcross-gomel\.by\/news\/hotite-delat-mir-dobree-i-bezopasnee\/" target="_blank" rel="noopener noreferrer"/);
assert.equal((campaigns.match(/<li>/g) || []).length, 3);
assert.match(campaigns, /src="assets\/volunteers\/redcross-emergency-response\.webp"/);
context.renderVolunteerCampaigns([]);
assert.match(boxes['#volunteerCampaignList'].innerHTML, /empty-state/);
console.log('PASS: безопасный вывод источников, волонтёров и актуальных наборов');
