'use strict';
/* Интеграционный тест API с тестовым Telegram-адаптером.
   Работает на отдельной копии сервера и не трогает реальную базу или Telegram. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { hashPassword } = require('../auth');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE = path.join(__dirname, '.tmp-telegram-server');
const PORT = 34000 + (process.pid % 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const LOG = path.join(FIXTURE, 'tg-events.jsonl');
let child;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function request(method, route, body, session = {}) {
  return new Promise((resolve, reject) => {
    const data = body == null ? '' : JSON.stringify(body);
    const headers = {};
    if (data) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(data); }
    if (session.cookie) headers.Cookie = session.cookie;
    if (session.csrf) headers['X-CSRF-Token'] = session.csrf;
    const req = http.request(BASE + route, { method, headers }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => {
        let parsed = text;
        try { parsed = JSON.parse(text); } catch { /* текстовый ответ */ }
        resolve({ status: res.statusCode, body: parsed, headers: res.headers });
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}
function events() {
  try { return fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
  catch { return []; }
}
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode != null) throw new Error('Тестовый сервер завершился до запуска');
    try { if ((await request('GET', '/api/public')).status === 200) return; } catch { /* ещё запускается */ }
    await delay(50);
  }
  throw new Error('Тестовый сервер не запустился');
}
async function stopServer() {
  if (!child || child.exitCode != null) return;
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill();
  await exited;
}
let msgSeq = 0;
function tgMsg(chatId, username, text) {
  msgSeq++;
  return { message_id: msgSeq, from: { id: chatId, username }, chat: { id: chatId }, text };
}
/* Прогоняет сообщения через настоящий tg-bot.js (long polling в тесте не нужен: сообщения подаются триггер-файлом). */
async function runBot(messages) {
  const count = () => events().filter(e => e.type === 'triggerDone' || e.type === 'triggerError').length;
  const before = count();
  const tmp = path.join(FIXTURE, 'tg-trigger.tmp');
  fs.writeFileSync(tmp, JSON.stringify({ messages }));
  fs.renameSync(tmp, path.join(FIXTURE, 'tg-trigger.json'));
  for (let i = 0; i < 150; i++) {
    const list = events().filter(e => e.type === 'triggerDone' || e.type === 'triggerError');
    if (list.length > before) {
      const last = list.at(-1);
      if (last.type === 'triggerError') throw new Error('Ошибка обработки сообщений ботом:\n' + last.text);
      return;
    }
    await delay(20);
  }
  throw new Error('Бот не обработал сообщения за отведённое время');
}
function botDrafts() {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE, 'server-data', 'tg-bot.json'), 'utf8')).drafts || {};
}

async function run() {
  fs.rmSync(FIXTURE, { recursive: true, force: true });
  fs.mkdirSync(path.join(FIXTURE, 'data'), { recursive: true });
  fs.mkdirSync(path.join(FIXTURE, 'server-data'), { recursive: true });
  fs.mkdirSync(path.join(FIXTURE, 'assets', 'squads'), { recursive: true });
  fs.writeFileSync(path.join(FIXTURE, 'assets', 'squads', 'test.jpg'), 'test');
  for (const file of ['server.js', 'auth.js']) fs.copyFileSync(path.join(ROOT, file), path.join(FIXTURE, file));
  fs.copyFileSync(path.join(ROOT, 'data', 'seed-content.js'), path.join(FIXTURE, 'data', 'seed-content.js'));
  fs.copyFileSync(path.join(ROOT, 'data', 'vacancies.js'), path.join(FIXTURE, 'data', 'vacancies.js'));
  fs.copyFileSync(path.join(ROOT, 'tg-bot.js'), path.join(FIXTURE, 'tg-bot-real.js'));
  fs.writeFileSync(path.join(FIXTURE, 'server-data', 'db.json'), JSON.stringify({ gallery: [], volunteers: [], documents: [], explanations: [], submissions: [] }));
  fs.writeFileSync(path.join(FIXTURE, 'server-data', 'users.json'), JSON.stringify([{ login: 'admin', hash: hashPassword('TestPassword123'), mustChange: false }]));
  fs.writeFileSync(path.join(FIXTURE, 'tg-bot.js'), `
    const fs = require('fs');
    const path = require('path');
    const real = require('./tg-bot-real.js');
    const record = (type, text) => fs.appendFileSync(process.env.TG_TEST_LOG, JSON.stringify({ type, text }) + '\\n');
    const TRIGGER = path.join(__dirname, 'tg-trigger.json');
    let hooks = {}, busy = false;
    module.exports = {
      start(h) {
        hooks = h || {};
        record('start', JSON.stringify({
          resolve: typeof h.resolveVacancy, save: typeof h.saveBotResponse, latest: typeof h.getLatestResponses,
          link: typeof h.linkChat, responses: typeof h.getResponses
        }));
        setInterval(async () => {
          if (busy || !fs.existsSync(TRIGGER)) return;
          busy = true;
          try {
            const batch = JSON.parse(fs.readFileSync(TRIGGER, 'utf8'));
            fs.rmSync(TRIGGER, { force: true });
            const wrapped = { ...hooks, send: async (chatId, text) => { record('botSend', JSON.stringify({ chatId, text })); return { ok: true }; } };
            for (const message of batch.messages || []) await real.handleMessage(message, hooks.getPendingCount, hooks.getLatest, wrapped);
            record('triggerDone', '');
          } catch (e) {
            record('triggerError', String(e && e.stack || e));
          } finally { busy = false; }
        }, 25);
      },
      notifyModerator(text) { record('notifyModerator', text); return Promise.resolve(); },
      broadcast(text) { record('broadcast', text); return Promise.resolve(); },
      send(chatId, text) { record('botSend', JSON.stringify({ chatId, text })); return Promise.resolve({ ok: true }); }
    };
  `);

  child = spawn(process.execPath, ['server.js'], {
    cwd: FIXTURE,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', TG_TEST_LOG: LOG, DEEPSEEK_API_KEY: '', TG_TOKEN: '', TG_MODERATOR_USERNAME: 'moderator' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverOutput = '';
  child.stdout.on('data', chunk => { serverOutput += chunk; });
  child.stderr.on('data', chunk => { serverOutput += chunk; });

  try {
    await waitForServer();
    const startEvent = events().find(x => x.type === 'start');
    assert.ok(startEvent, 'Бот должен запускаться вместе с сервером');
    const startHooks = JSON.parse(startEvent.text);
    assert.deepEqual(startHooks, { resolve: 'function', save: 'function', latest: 'function', link: 'function', responses: 'function' }, 'server.js передаёт боту хуки откликов, подключения чата и /responses');

    const login = await request('POST', '/api/admin/login', { login: 'admin', password: 'TestPassword123' });
    assert.equal(login.status, 200);
    const session = { cookie: login.headers['set-cookie'][0].split(';')[0], csrf: login.body.csrf };
    const submission = {
      offerType: 'vacancy', catalogCategory: 'Первая работа', gszUrl: 'https://gsz.gov.by/vacancies/test',
      title: 'Тестовая вакансия для Telegram', employer: 'Тестовая организация', city: 'Гомель',
      sphere: 'Производство', pay: 'По договорённости', schedule: 'Полный день', description: 'Описание тестовой вакансии для проверки уведомлений.',
      telegram: '@test_org'
    };
    const created = await request('POST', '/api/submissions', submission);
    assert.equal(created.status, 201);
    assert.match(created.body.replyLink, /^https:\/\/t\.me\/prostartbrsmbot\?start=r_[a-f0-9]{16}$/, 'Ответ содержит ссылку для подключения бота организации');
    assert.equal(events().filter(x => x.type === 'notifyModerator').length, 1, 'Новая заявка должна уведомлять модератора');

    const state = await request('GET', '/api/admin/state', null, session);
    const item = state.body.submissions.find(x => x.title === submission.title);
    assert.ok(item, 'Заявка должна сохраниться');
    const approved = await request('POST', `/api/admin/submissions/${item.id}/decision`, { status: 'approved', checked: true, note: '' }, session);
    assert.equal(approved.status, 200);
    assert.equal(events().filter(x => x.type === 'broadcast').length, 1, 'Первое одобрение должно запускать рассылку');
    assert.match(events().find(x => x.type === 'broadcast').text, /Тестовая вакансия для Telegram/);

    await request('POST', `/api/admin/submissions/${item.id}/decision`, { status: 'approved', checked: true, note: '' }, session);
    assert.equal(events().filter(x => x.type === 'broadcast').length, 1, 'Повторное одобрение не должно дублировать рассылку');

    /* Отклики подростков на вакансию организации: @username и сообщение уходят модератору/организации. */
    assert.match(created.body.replyLink, new RegExp('start=r_' + item.replyToken + '$'), 'Токен заявки совпадает со ссылкой из ответа');
    const pub = await request('GET', '/api/public');
    const pubVac = pub.body.vacancies.find(v => v.id === 'sub-' + item.id);
    assert.ok(pubVac && pubVac.internal === true && pubVac.acceptsResponses === true && pubVac.sourceName === 'Заявка организации', 'Вакансия организации доступна для откликов');
    const respBody = { vacancyId: 'sub-' + item.id, name: 'Тест Подросток', telegram: '@test_teen', message: 'Хочу попробовать, свободен после уроков.', consent: true };
    assert.equal((await request('POST', '/api/responses', { ...respBody, consent: false })).status, 400, 'Без согласия отклик отклоняется');
    assert.equal((await request('POST', '/api/responses', { ...respBody, telegram: 'плохой' })).status, 400, 'Некорректный @username отклоняется');
    const notesBefore = events().filter(x => x.type === 'notifyModerator').length;
    const resp = await request('POST', '/api/responses', respBody);
    assert.equal(resp.status, 201);
    assert.equal(resp.body.delivered, false, 'Без подключённого чата отклик не доставлен напрямую');
    const note = events().filter(x => x.type === 'notifyModerator').slice(notesBefore).pop();
    assert.ok(note && /@test_teen/.test(note.text) && /start=r_/.test(note.text), 'Модератор получает отклик с @username и ссылкой для подключения бота организации');
    const stateWithResp = await request('GET', '/api/admin/state', null, session);
    assert.equal(stateWithResp.body.responses.length, 1, 'Отклик сохраняется в базе и виден в админке');
    assert.equal(stateWithResp.body.responses[0].submissionId, item.id);
    assert.equal(stateWithResp.body.responses[0].telegram, 'test_teen');
    assert.equal(stateWithResp.body.botUsername, 'prostartbrsmbot');
    assert.equal((await request('POST', '/api/responses', { ...respBody, vacancyId: 'sub-0000000000000000' })).status, 404, 'Отклик на несуществующую вакансию отклоняется');

    /* Отклики через Telegram-бота: /start r_<token>, v_<id> (заявка организации и вакансия ГСЗ), /cancel, /responses */
    const feedRaw = fs.readFileSync(path.join(ROOT, 'data', 'vacancies.js'), 'utf8');
    const feed = JSON.parse(feedRaw.slice(feedRaw.indexOf('{'), feedRaw.lastIndexOf('}') + 1));
    const gsz = feed.items.find(v => v && v.id && (!v.status || v.status === 'open') && (!v.validUntil || !(Date.parse(v.validUntil) < Date.now())));
    assert.ok(gsz, 'В data/vacancies.js должна быть открытая вакансия для проверки бота');
    const botStartParam = 'v_' + gsz.id;
    assert.ok(botStartParam.length <= 64, 'start-параметр v_<id> укладывается в лимит Telegram');

    await runBot([tgMsg(900, 'test_org', '/start r_' + item.replyToken)]);
    let adm = await request('GET', '/api/admin/state', null, session);
    let linked = adm.body.submissions.find(x => x.id === item.id);
    assert.equal(linked.chatId, 900, 'Бот подключает чат организации к заявке по r_-ссылке');
    assert.equal(linked.chatUsername, 'test_org');

    await runBot([tgMsg(920, 'anna_teen', '/start v_sub-' + item.id)]);
    let drafts = botDrafts();
    assert.ok(drafts['920'] && drafts['920'].step === 'name' && drafts['920'].vacancyId === 'sub-' + item.id, 'Deep-link v_sub-… открывает черновик отклика');
    await runBot([tgMsg(920, 'anna_teen', 'Я')]);
    assert.equal(botDrafts()['920'].step, 'name', 'Слишком короткое имя не пропускается');
    await runBot([tgMsg(920, 'anna_teen', 'Анна Тестовая')]);
    assert.equal(botDrafts()['920'].step, 'telegram');
    await runBot([tgMsg(920, 'anna_teen', 'плохой')]);
    assert.equal(botDrafts()['920'].step, 'telegram', 'Некорректный username не пропускается');
    await runBot([tgMsg(920, 'anna_teen', '@anna_teen')]);
    assert.equal(botDrafts()['920'].step, 'message');
    await runBot([tgMsg(920, 'anna_teen', 'Хочу попробовать, свободна после уроков.')]);
    assert.equal(botDrafts()['920'].step, 'confirm');
    let respAdmin = await request('GET', '/api/admin/state', null, session);
    assert.equal(respAdmin.body.responses.length, 1, 'До подтверждения «да» отклик из бота не сохраняется');
    const sendsBefore = events().filter(e => e.type === 'botSend').length;
    await runBot([tgMsg(920, 'anna_teen', 'да')]);
    drafts = botDrafts();
    assert.ok(!drafts['920'], 'После отправки черновик удаляется');
    respAdmin = await request('GET', '/api/admin/state', null, session);
    assert.equal(respAdmin.body.responses.length, 2, 'Отклик из бота сохраняется в db.responses');
    const botOrg = respAdmin.body.responses[0];
    assert.equal(botOrg.submissionId, item.id);
    assert.equal(botOrg.vacancyId, 'sub-' + item.id);
    assert.equal(botOrg.vacancyTitle, item.title);
    assert.equal(botOrg.employer, item.employer);
    assert.equal(botOrg.city, item.city);
    assert.equal(botOrg.kind, 'org');
    assert.equal(botOrg.channel, 'telegram-bot');
    assert.equal(botOrg.sourceName, 'Заявка организации');
    assert.equal(botOrg.name, 'Анна Тестовая');
    assert.equal(botOrg.telegram, 'anna_teen', 'username из шага Telegram сохраняется без @');
    assert.equal(botOrg.message, 'Хочу попробовать, свободна после уроков.');
    assert.ok(botOrg.id && botOrg.createdAt);
    const botSends = events().filter(e => e.type === 'botSend').slice(sendsBefore).map(e => JSON.parse(e.text));
    assert.ok(botSends.some(m => String(m.chatId) === '900' && /Анна Тестовая/.test(m.text) && /@anna_teen/.test(m.text)), 'Подключённый чат организации получает отклик из бота');
    assert.ok(botSends.some(m => String(m.chatId) === '920' && /Отклик отправлен организации/.test(m.text)), 'Подросток получает в боте подтверждение доставки');

    await runBot([tgMsg(921, 'boris_teen', '/start ' + botStartParam)]);
    drafts = botDrafts();
    assert.ok(drafts['921'] && drafts['921'].step === 'name' && drafts['921'].vacancyId === gsz.id && drafts['921'].kind === 'external', 'Deep-link v_<gsz-id> открывает черновик отклика на внешнюю вакансию');
    await runBot([tgMsg(921, 'boris_teen', 'Борис Подросток')]);
    await runBot([tgMsg(921, 'boris_teen', 'да')]);
    assert.equal(botDrafts()['921'].telegram, 'boris_teen', 'На шаге username «да» подставляет username из Telegram');
    await runBot([tgMsg(921, 'boris_teen', 'Интересно попробовать, готов к обучению.')]);
    assert.equal(botDrafts()['921'].step, 'confirm');
    respAdmin = await request('GET', '/api/admin/state', null, session);
    assert.equal(respAdmin.body.responses.length, 2, 'Черновик ГСЗ не сохраняется до подтверждения');
    const notesBeforeGsz = events().filter(e => e.type === 'notifyModerator').length;
    const sendsBeforeGsz = events().filter(e => e.type === 'botSend').length;
    await runBot([tgMsg(921, 'boris_teen', 'да')]);
    assert.ok(!botDrafts()['921']);
    respAdmin = await request('GET', '/api/admin/state', null, session);
    assert.equal(respAdmin.body.responses.length, 3);
    const botGsz = respAdmin.body.responses[0];
    assert.equal(botGsz.kind, 'external');
    assert.equal(botGsz.submissionId, '');
    assert.equal(botGsz.vacancyId, gsz.id);
    assert.equal(botGsz.vacancyTitle, gsz.title);
    assert.equal(botGsz.employer, gsz.employer);
    assert.equal(botGsz.city, gsz.city);
    assert.equal(botGsz.sourceName, gsz.sourceName);
    assert.equal(botGsz.sourceUrl, gsz.sourceUrl || '');
    assert.equal(botGsz.gszUrl, gsz.gszUrl || '');
    assert.equal(botGsz.channel, 'telegram-bot');
    assert.equal(botGsz.telegram, 'boris_teen');
    assert.equal(botGsz.name, 'Борис Подросток');
    assert.equal(botGsz.message, 'Интересно попробовать, готов к обучению.');
    const gszNote = events().filter(e => e.type === 'notifyModerator').slice(notesBeforeGsz).pop();
    assert.ok(gszNote && /внешнюю вакансию/.test(gszNote.text) && gszNote.text.includes(gsz.title) && /@boris_teen/.test(gszNote.text) && /Передай отклик работодателю/.test(gszNote.text), 'Куратор/модератор получает отклик на внешнюю вакансию');
    assert.ok(gszNote.text.includes(gsz.gszUrl || gsz.sourceUrl), 'В уведомлении куратору есть ссылка на первоисточник');
    const gszSends = events().filter(e => e.type === 'botSend').slice(sendsBeforeGsz).map(e => JSON.parse(e.text));
    assert.ok(gszSends.some(m => String(m.chatId) === '921' && /Отклик сохранён и передан куратору/.test(m.text)), 'Подростку приходит подтверждение, что отклик передан куратору');

    await runBot([tgMsg(922, 'olga_teen', '/start ' + botStartParam)]);
    assert.ok(botDrafts()['922']);
    await runBot([tgMsg(922, 'olga_teen', '/cancel')]);
    assert.ok(!botDrafts()['922'], '/cancel удаляет черновик');
    await runBot([tgMsg(922, 'olga_teen', '/start v_zzz-unknown')]);
    assert.ok(!botDrafts()['922'], 'Неизвестная вакансия не открывает черновик');
    await runBot([
      tgMsg(922, 'olga_teen', '/start v_sub-' + item.id),
      tgMsg(922, 'olga_teen', 'Ольга Тестовая'),
      tgMsg(922, 'olga_teen', 'olga_teen'),
      tgMsg(922, 'olga_teen', 'Сообщение для отмены на подтверждении.'),
      tgMsg(922, 'olga_teen', 'нет')
    ]);
    assert.ok(!botDrafts()['922'], '«нет» на подтверждении удаляет черновик');
    respAdmin = await request('GET', '/api/admin/state', null, session);
    assert.equal(respAdmin.body.responses.length, 3, 'Отменённые черновики не попадают в db.responses');

    const orgSendsBefore = events().filter(e => e.type === 'botSend').length;
    await runBot([tgMsg(900, 'test_org', '/responses')]);
    const orgSends = events().filter(e => e.type === 'botSend').slice(orgSendsBefore).map(e => JSON.parse(e.text));
    assert.ok(orgSends.some(m => String(m.chatId) === '900' && /Анна Тестовая/.test(m.text) && /@anna_teen/.test(m.text)), 'Чат организации получает отклики по своей заявке');
    assert.ok(!orgSends.some(m => /Борис Подросток/.test(m.text)), 'Чат организации не видит отклики на чужие и внешние вакансии');

    await runBot([tgMsg(777, 'moderator', '/start')]);
    const modSendsBefore = events().filter(e => e.type === 'botSend').length;
    await runBot([tgMsg(777, 'moderator', '/responses')]);
    const modSends = events().filter(e => e.type === 'botSend').slice(modSendsBefore).map(e => JSON.parse(e.text));
    assert.ok(modSends.some(m => String(m.chatId) === '777' && /Борис Подросток/.test(m.text) && /внешняя \(передать работодателю\)/.test(m.text) && /Анна Тестовая/.test(m.text)), 'Модератор получает последние отклики, включая отклики на внешние вакансии');

    const gallery = await request('POST', '/api/admin/gallery', {
      image: 'assets/squads/test.jpg', kind: 'Студенческий отряд', name: 'Тестовый студотряд',
      school: 'Тестовое учреждение', city: 'Гомель', source: 'https://example.com/student-squad'
    }, session);
    assert.equal(gallery.status, 201);
    assert.equal(gallery.body.source, 'https://example.com/student-squad', 'Галерея должна сохранять ссылку на источник');
    assert.equal(events().filter(x => x.type === 'broadcast').length, 2, 'Новое фото студотряда должно попадать в рассылку');
    const galleryUpdated = await request('PUT', `/api/admin/gallery/${gallery.body.id}`, {
      image: 'assets/squads/test.jpg', kind: 'Студенческий отряд', name: 'Обновлённый студотряд',
      school: 'Тестовое учреждение', city: 'Гомель'
    }, session);
    assert.equal(galleryUpdated.status, 200);
    assert.equal(galleryUpdated.body.source, 'https://example.com/student-squad', 'Редактирование галереи не должно стирать источник');

    const volunteer = await request('POST', '/api/admin/volunteers', {
      abbr: 'ТЕСТ', title: 'Тестовый волонтёрский отряд', school: 'Тестовое учреждение', city: 'Гомель',
      count: 10, description: '', actions: [], photos: ['assets/squads/test.jpg'], source: 'https://example.com/volunteer-squad'
    }, session);
    assert.equal(volunteer.status, 201);
    assert.equal(volunteer.body.source, 'https://example.com/volunteer-squad', 'Карточка волонтёров должна сохранять ссылку на источник');
    assert.equal(events().filter(x => x.type === 'broadcast').length, 3, 'Новый волонтёрский отряд должен попадать в рассылку');
    const volunteerUpdated = await request('PUT', `/api/admin/volunteers/${volunteer.body.id}`, {
      abbr: 'ТЕСТ', title: 'Обновлённый волонтёрский отряд', school: 'Тестовое учреждение', city: 'Гомель',
      count: 10, description: '', actions: [], photos: ['assets/squads/test.jpg']
    }, session);
    assert.equal(volunteerUpdated.status, 200);
    assert.equal(volunteerUpdated.body.source, 'https://example.com/volunteer-squad', 'Редактирование карточки не должно стирать источник');

    const campaign = {
      title: 'Тестовый набор в команду реагирования', organization: 'Тестовая организация', city: 'Гомельская область',
      description: 'Проверка публикации актуального набора волонтёров.',
      benefits: ['Знания и опыт', 'Дружное сообщество', 'Значимая помощь'], phone: '+375 (23) 256-85-71',
      source: 'https://example.com/volunteer-campaign', image: 'assets/squads/test.jpg'
    };
    const invalidCampaign = await request('POST', '/api/admin/volunteer-campaigns', { ...campaign, phone: 'не телефон' }, session);
    assert.equal(invalidCampaign.status, 400, 'Некорректный телефон набора должен быть отклонён');
    assert.equal(events().filter(x => x.type === 'broadcast').length, 3, 'Ошибка валидации не должна запускать рассылку');
    const createdCampaign = await request('POST', '/api/admin/volunteer-campaigns', campaign, session);
    assert.equal(createdCampaign.status, 201);
    assert.equal(createdCampaign.body.phone, '+375 (23) 256-85-71');
    const publicData = await request('GET', '/api/public');
    assert.ok(publicData.body.volunteerCampaigns.some(x => x.id === createdCampaign.body.id), 'Набор должен появиться в публичном API');
    const campaignBroadcasts = events().filter(x => x.type === 'broadcast');
    assert.equal(campaignBroadcasts.length, 4, 'Только создание набора должно запускать рассылку');
    assert.match(campaignBroadcasts.at(-1).text, /#volunteer-campaigns/);
    assert.match(campaignBroadcasts.at(-1).text, /Тестовый набор в команду реагирования/);
    const updatedCampaign = await request('PUT', `/api/admin/volunteer-campaigns/${createdCampaign.body.id}`, { ...campaign, title: 'Обновлённый набор' }, session);
    assert.equal(updatedCampaign.status, 200);
    assert.equal(updatedCampaign.body.title, 'Обновлённый набор');
    assert.equal(updatedCampaign.body.createdAt, createdCampaign.body.createdAt, 'Редактирование должно сохранять дату создания');
    assert.equal(events().filter(x => x.type === 'broadcast').length, 4, 'Редактирование набора не должно запускать рассылку');
    const deletedCampaign = await request('DELETE', `/api/admin/volunteer-campaigns/${createdCampaign.body.id}`, null, session);
    assert.equal(deletedCampaign.status, 200);
    assert.equal(events().filter(x => x.type === 'broadcast').length, 4, 'Удаление набора не должно запускать рассылку');
    console.log('PASS: запуск бота, уведомления, рассылки, источники фото и управление актуальными наборами');
  } catch (error) {
    if (serverOutput) console.error(serverOutput);
    throw error;
  } finally {
    await stopServer();
    fs.rmSync(FIXTURE, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
