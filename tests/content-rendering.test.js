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

/* Ссылка на первоисточник и запасной поиск на rework.by для вакансий ГСЗ. */
const srcStart = source.indexOf('  function reworkSearchUrl(title){');
const srcEnd = source.indexOf('  const icons = {', srcStart);
assert.ok(srcStart >= 0 && srcEnd > srcStart, 'В app.js должны быть функции ссылок на источник');
const srcCtx = {
  esc: context.esc,
  safeHref: value => /^https?:\/\//i.test(value || '') ? value : '#'
};
vm.createContext(srcCtx);
vm.runInContext(source.slice(srcStart, srcEnd), srcCtx);
const gszRef = srcCtx.sourceRef({ title: 'Уборщик территорий', sourceName: 'gsz.gov.by', sourceUrl: 'https://gsz.gov.by/registration/vacancy/abc/' });
assert.match(gszRef, /<a href="https:\/\/gsz\.gov\.by\/registration\/vacancy\/abc\/" target="_blank" rel="noopener noreferrer">gsz\.gov\.by ↗<\/a>/, 'Ссылка на реальный источник ГСЗ остаётся');
assert.match(gszRef, /<a href="https:\/\/rework\.by\/vakansii\/\?text=%D0%A3%D0%B1%D0%BE%D1%80%D1%89%D0%B8%D0%BA%20%D1%82%D0%B5%D1%80%D1%80%D0%B8%D1%82%D0%BE%D1%80%D0%B8%D0%B9" target="_blank" rel="noopener noreferrer"/, 'Рядом с ГСЗ есть запасной поиск на rework.by по названию');
const reworkRef = srcCtx.sourceRef({ title: 'Курьер', sourceName: 'rework.by', sourceUrl: 'https://rework.by/job/1/kurier' });
assert.match(reworkRef, /href="https:\/\/rework\.by\/job\/1\/kurier"/, 'У вакансии rework.by — прямая ссылка на rework.by');
assert.doesNotMatch(reworkRef, /vakansii\/\?text=/, 'Лишний поиск для rework.by не добавляется');
assert.equal(srcCtx.sourceRef({ title: 'Заявка организации', sourceName: 'Заявка организации' }), 'Заявка организации', 'У заявки организации без URL нет ссылки-обманки');
assert.doesNotMatch(srcCtx.sourceRef({ title: 'x', sourceName: 'evil', sourceUrl: 'javascript:alert(1)' }), /javascript:/, 'Опасная ссылка не попадает в разметку');
assert.equal(srcCtx.reworkSearchUrl(''), 'https://rework.by/vakansii/', 'Пустой запрос ведёт на общий поиск rework.by');

/* Формы и разметка нового потока откликов через Telegram. */
const pageHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const adminJs = fs.readFileSync(path.join(__dirname, '..', 'admin', 'admin.js'), 'utf8');
assert.match(pageHtml, /name="telegram"/, 'Форма организации содержит поле Telegram');
assert.match(pageHtml, /id="partnerSubmitResult"/, 'После отправки заявки показывается блок подключения бота');
assert.match(pageHtml, /id="partnerBotLink"/, 'В блоке есть ссылка для подключения бота');
assert.match(source, /id="responseForm"/, 'В окне вакансии организации есть форма отклика');
assert.match(source, /fetch\('api\/responses'/, 'Форма отклика отправляет данные на /api/responses');
assert.match(source, /d\.replyLink/, 'Сайт показывает replyLink из ответа на заявку');
assert.match(source, /name="consent"/, 'Форма отклика содержит согласие на передачу контакта');
assert.match(adminJs, /state\.responses/, 'Админка выводит отклики подростков');
assert.match(adminJs, /s\.replyToken/, 'Админка показывает ссылку подключения бота');
assert.match(adminJs, /s\.telegram/, 'Админка показывает Telegram организации');
console.log('PASS: безопасный вывод источников, волонтёров и актуальных наборов');
