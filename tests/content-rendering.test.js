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

/* Ссылка на первоисточник: только прямая ссылка, без подмен на rework.by. */
const srcStart = source.indexOf('  function sourceRef(j){');
const srcEnd = source.indexOf('  const icons = {', srcStart);
assert.ok(srcStart >= 0 && srcEnd > srcStart, 'В app.js должна быть функция ссылки на источник');
const srcCtx = {
  tgBotUsername: 'prostartbrsmbot',
  esc: context.esc,
  safeHref: value => /^https?:\/\//i.test(value || '') ? value : '#'
};
vm.createContext(srcCtx);
vm.runInContext(source.slice(srcStart, srcEnd), srcCtx);
const gszRef = srcCtx.sourceRef({ title: 'Уборщик территорий', sourceName: 'gsz.gov.by', sourceUrl: 'https://gsz.gov.by/registration/vacancy/abc/' });
assert.equal(gszRef, '<a href="https://gsz.gov.by/registration/vacancy/abc/" target="_blank" rel="noopener noreferrer">gsz.gov.by ↗</a>', 'В карточке только прямая ссылка на первоисточник ГСЗ');
assert.equal(srcCtx.sourceRef({ title: 'Заявка организации', sourceName: 'Заявка организации' }), 'Заявка организации', 'У заявки организации без URL нет ссылки-обманки');
assert.doesNotMatch(srcCtx.sourceRef({ title: 'x', sourceName: 'evil', sourceUrl: 'javascript:alert(1)' }), /javascript:/, 'Опасная ссылка не попадает в разметку');
assert.doesNotMatch(source, /reworkSearchUrl|rework\.by\/vakansii/, 'На сайте нет запасных ссылок на rework.by');
assert.match(source, /Откликнуться на \$\{sourceLabel\} <span>↗<\/span>/, 'У внешней вакансии кнопка ведёт на сайт источника с подписью «Откликнуться на …»');
assert.match(source, /«Сохранить» просто добавит карточку в «Мои отклики»/, 'Есть пояснение, что «Сохранить» не отправляет отклик');

/* Отклик через Telegram-бота: deep-link ?start=v_<id> для внешних вакансий и заявок организаций. */
assert.equal(typeof srcCtx.botStartUrl, 'function', 'В app.js должна быть функция ссылки на бота');
assert.equal(srcCtx.botStartUrl({ id: 'gsz-6f49a3fc-ded8-4dc8-8743-d0fed606bd92' }), 'https://t.me/prostartbrsmbot?start=v_gsz-6f49a3fc-ded8-4dc8-8743-d0fed606bd92', 'Внешняя вакансия ведёт в бота по её id');
assert.equal(srcCtx.botStartUrl({ id: 'sub-0123456789abcdef' }), 'https://t.me/prostartbrsmbot?start=v_sub-0123456789abcdef', 'Заявка организации ведёт в бота по её id');
assert.equal(srcCtx.botStartUrl({ id: 'плохой id' }), '', 'Некорректный id не попадает в ссылку бота');
assert.ok(srcCtx.botStartUrl({ id: 'gsz-1' }).length <= 'https://t.me/'.length + 32 + '?start=v_'.length + 46, 'start-параметр Telegram укладывается в лимит 64 символа');
srcCtx.tgBotUsername = 'other_bot';
assert.match(srcCtx.botStartUrl({ id: 'gsz-1' }), /^https:\/\/t\.me\/other_bot\?start=v_gsz-1$/, 'Имя бота берётся из публичного API');
srcCtx.tgBotUsername = 'плохое имя';
assert.match(srcCtx.botStartUrl({ id: 'gsz-1' }), /^https:\/\/t\.me\/prostartbrsmbot\?start=v_gsz-1$/, 'Некорректное имя бота заменяется запасным');
assert.match(source, /Удобнее в Telegram\? <a href="\$\{esc\(botUrl\)\}"/, 'У вакансии организации рядом с формой есть ссылка на бота');
assert.match(source, /href="\$\{esc\(botUrl\)\}" target="_blank" rel="noopener noreferrer">Откликнуться через бота <span>↗<\/span><\/a>/, 'В окне внешней вакансии есть кнопка «Откликнуться через бота»');

/* «Мои отклики»: отклик через Telegram-бота для актуальных сохранённых вакансий. */
const botFnStart = source.indexOf('  function applicationBotUrl(item){');
const botFnEnd = source.indexOf('  function renderApplications(){', botFnStart);
assert.ok(botFnStart >= 0 && botFnEnd > botFnStart, 'В app.js должна быть функция ссылки на бота для «Моих откликов»');
const appCtx = {
  allJobs: [
    { id: 'gsz-1', status: 'open' },
    { id: 'sub-abc', status: 'open' },
    { id: 'gsz-old', status: 'filled' },
    { id: 'gsz-exp', status: 'open', expired: true }
  ],
  isJobOpen: j => (!j.status || j.status === 'open') && !j.expired,
  isTeenSuitable: () => true,
  botStartUrl: j => 'https://t.me/prostartbrsmbot?start=v_' + j.id
};
vm.createContext(appCtx);
vm.runInContext(source.slice(botFnStart, botFnEnd), appCtx);
assert.equal(appCtx.applicationBotUrl({ id: 'gsz-1' }), 'https://t.me/prostartbrsmbot?start=v_gsz-1', 'Актуальная внешняя вакансия в «Моих откликах» ведёт в бота');
assert.equal(appCtx.applicationBotUrl({ id: 'sub-abc' }), 'https://t.me/prostartbrsmbot?start=v_sub-abc', 'Актуальная заявка организации в «Моих откликах» ведёт в бота');
assert.equal(appCtx.applicationBotUrl({ id: 'gsz-old' }), '', 'Закрытая вакансия не показывает кнопку бота');
assert.equal(appCtx.applicationBotUrl({ id: 'gsz-exp' }), '', 'Просроченная вакансия не показывает кнопку бота');
assert.equal(appCtx.applicationBotUrl({ id: 'det-1' }), '', 'Неизвестная вакансия (в т.ч. студотряд) не показывает кнопку бота');
assert.match(source, /applicationBotUrl\(x\)/, 'Список «Мои отклики» использует ссылку на бота');
assert.match(source, /class="button button-primary application-bot" href="\$\{esc\(botUrl\)\}" target="_blank" rel="noopener noreferrer">Откликнуться через бота <span>↗<\/span><\/a>/, 'В «Моих откликах» есть кнопка «Откликнуться через бота»');
assert.match(source, /allJobs\.push\(\.\.\.add\);jobs\.push\(\.\.\.add\);fillFilters\(\);renderJobs\(\);\}\s*renderApplications\(\);/, 'После загрузки вакансий с сервера список «Мои отклики» обновляется');
assert.match(source, /отклик сохранится у нас, уйдёт работодателю.*и куратору/, 'В окне внешней вакансии поясняется роль куратора и доставка на email');
assert.match(source, /d\.emailSent&&d\.telegramDelivered\?'на email и в Telegram'/, 'Сообщение об успехе учитывает доставку на email и в Telegram');

/* Формы и разметка нового потока откликов через Telegram. */
const pageHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const adminJs = fs.readFileSync(path.join(__dirname, '..', 'admin', 'admin.js'), 'utf8');
assert.match(pageHtml, /name="telegram"/, 'Форма организации содержит поле Telegram');
assert.match(pageHtml, /name="email" placeholder="hr@organization\.by" type="email"/, 'Форма организации содержит поле Email');
assert.match(adminJs, /submissions\/' \+ s\.id \+ '\/contact'/, 'Админка сохраняет email организации через /contact');
assert.match(pageHtml, /id="partnerSubmitResult"/, 'После отправки заявки показывается блок подключения бота');
assert.match(pageHtml, /id="partnerBotLink"/, 'В блоке есть ссылка для подключения бота');
assert.match(source, /id="responseForm"/, 'В окне вакансии организации есть форма отклика');
assert.match(source, /fetch\('api\/responses'/, 'Форма отклика отправляет данные на /api/responses');
assert.match(source, /d\.replyLink/, 'Сайт показывает replyLink из ответа на заявку');
assert.match(source, /name="consent"/, 'Форма отклика содержит согласие на передачу контакта');
assert.match(adminJs, /state\.responses/, 'Админка выводит отклики подростков');
assert.match(adminJs, /s\.replyToken/, 'Админка показывает ссылку подключения бота');
assert.match(adminJs, /s\.telegram/, 'Админка показывает Telegram организации');
assert.match(adminJs, /externalResponses/, 'Админка показывает отклики на внешние вакансии через бота');
assert.match(adminJs, /r\.vacancyTitle \|\| r\.title/, 'У отклика через бота видно название вакансии');
console.log('PASS: безопасный вывод источников, волонтёров и актуальных наборов');
