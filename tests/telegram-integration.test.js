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

async function run() {
  fs.rmSync(FIXTURE, { recursive: true, force: true });
  fs.mkdirSync(path.join(FIXTURE, 'data'), { recursive: true });
  fs.mkdirSync(path.join(FIXTURE, 'server-data'), { recursive: true });
  fs.mkdirSync(path.join(FIXTURE, 'assets', 'squads'), { recursive: true });
  fs.writeFileSync(path.join(FIXTURE, 'assets', 'squads', 'test.jpg'), 'test');
  for (const file of ['server.js', 'auth.js']) fs.copyFileSync(path.join(ROOT, file), path.join(FIXTURE, file));
  fs.copyFileSync(path.join(ROOT, 'data', 'seed-content.js'), path.join(FIXTURE, 'data', 'seed-content.js'));
  fs.writeFileSync(path.join(FIXTURE, 'server-data', 'db.json'), JSON.stringify({ gallery: [], volunteers: [], documents: [], explanations: [], submissions: [] }));
  fs.writeFileSync(path.join(FIXTURE, 'server-data', 'users.json'), JSON.stringify([{ login: 'admin', hash: hashPassword('TestPassword123'), mustChange: false }]));
  fs.writeFileSync(path.join(FIXTURE, 'tg-bot.js'), `
    const fs = require('fs');
    const record = (type, text) => fs.appendFileSync(process.env.TG_TEST_LOG, JSON.stringify({ type, text }) + '\\n');
    module.exports = {
      start() { record('start', ''); },
      notifyModerator(text) { record('notifyModerator', text); return Promise.resolve(); },
      broadcast(text) { record('broadcast', text); return Promise.resolve(); }
    };
  `);

  child = spawn(process.execPath, ['server.js'], {
    cwd: FIXTURE,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', TG_TEST_LOG: LOG, DEEPSEEK_API_KEY: '', TG_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverOutput = '';
  child.stdout.on('data', chunk => { serverOutput += chunk; });
  child.stderr.on('data', chunk => { serverOutput += chunk; });

  try {
    await waitForServer();
    assert.equal(events().filter(x => x.type === 'start').length, 1, 'Бот должен запускаться вместе с сервером');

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
