'use strict';
/* ПРОСТАРТ — Telegram-бот @prostartbrsmbot.
   Работает внутри node server.js через long polling: отдельный хостинг и публичный IP не нужны.
   - Модератор (username из TG_MODERATOR_USERNAME): уведомления о новых заявках и решениях.
   - Пользователи: /start — подписка на новые вакансии и контент, /latest — последние вакансии, /stop — отписка. */
const https = require('https'), fs = require('fs'), path = require('path');

const TOKEN = process.env.TG_TOKEN || '';
const MODERATOR_USERNAME = (process.env.TG_MODERATOR_USERNAME || '').replace(/^@/, '').toLowerCase();
const SITE_URL = (process.env.SITE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const STATE_FILE = path.join(__dirname, 'server-data', 'tg-bot.json');

let state = { moderatorChatId: null, subscribers: [] };
try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch { /* первый запуск */ }
function saveState() {
  try { fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 2)); fs.renameSync(STATE_FILE + '.tmp', STATE_FILE); } catch (e) { console.error('[tg] не удалось сохранить состояние:', e.message); }
}

function callApi(method, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload || {});
    const req = https.request({ hostname: 'api.telegram.org', path: `/bot${TOKEN}/${method}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, timeout: 35000 }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('bad json')); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(body);
  });
}
async function send(chatId, text) {
  if (!chatId) return;
  try {
    const r = await callApi('sendMessage', { chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true });
    if (!r.ok) console.warn('[tg] sendMessage:', r.description);
    return r;
  } catch (e) { console.warn('[tg] sendMessage ошибка:', e.message); }
}
const notifyModerator = text => state.moderatorChatId ? send(state.moderatorChatId, text) : Promise.resolve();
async function broadcast(text) {
  for (const sub of [...state.subscribers]) {
    const r = await send(sub.chatId, text);
    if (r && r.error_code === 403) { state.subscribers = state.subscribers.filter(x => x.chatId !== sub.chatId); saveState(); } // пользователь заблокировал бота
    await new Promise(r2 => setTimeout(r2, 120)); // бережём лимиты Telegram
  }
}

const userHelp = 'Привет! Я бот проекта ПРОСТАРТ ✨\n\nТы подписан(а) на новости: буду присылать новые вакансии, отряды и фото с сайта.\n\nКоманды:\n/latest — последние опубликованные вакансии\n/stop — отписаться от рассылки\n/help — эта справка';
const moderatorHelp = 'Режим модератора включён ✅\n\nСюда будут приходить новые заявки от организаций и уведомления о решениях.\nМодерация: ' + SITE_URL + '/admin/\n\nКоманды:\n/pending — сколько заявок ждёт проверки\n/help — эта справка';
const isModerator = u => MODERATOR_USERNAME && (u.from.username || '').toLowerCase() === MODERATOR_USERNAME;

async function handleMessage(msg, getPendingCount, getLatest, hooks = {}) {
  const chatId = msg.chat.id, text = (msg.text || '').trim();
  if (!text.startsWith('/')) return;
  const parts = text.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();
  const arg = parts[1] || '';
  if (cmd === '/start') {
    // Подключение чата организации к заявке: https://t.me/<bot>?start=r_<token>.
    if (arg.startsWith('r_')) {
      const token = arg.slice(2);
      const res = hooks.linkChat && /^[a-f0-9]{16}$/.test(token) ? hooks.linkChat(token, chatId, (msg.from && msg.from.username) || '') : { result: 'missing' };
      if (res.result === 'missing') return send(chatId, 'Ссылка для подключения недействительна или устарела. Попроси у модератора новую.');
      if (res.result === 'conflict') return send(chatId, 'Эта вакансия уже подключена к другому чату. Если это ошибка — напиши модератору.');
      const sub = res.sub || {};
      const tail = sub.status === 'approved' ? '' : '\n\n⏳ Заявка ещё на проверке — отклики начнут приходить после публикации.';
      return send(chatId, `✅ Чат подключён к вакансии «${sub.title}».\nСюда будут приходить отклики подростков: имя, @username и сообщение — сможешь ответить им в Telegram.\n\nКоманды:\n/responses — последние отклики\n/help — справка${tail}`);
    }
    if (isModerator(msg)) {
      state.moderatorChatId = chatId; saveState();
      return send(chatId, moderatorHelp);
    }
    if (!state.subscribers.some(x => x.chatId === chatId)) {
      state.subscribers.push({ chatId, username: msg.from.username || '', since: new Date().toISOString() });
      saveState();
    }
    return send(chatId, userHelp);
  }
  if (cmd === '/responses') {
    const data = hooks.getResponses ? hooks.getResponses(chatId) : { linked: [], list: [] };
    if (!data.linked.length) return send(chatId, 'Этот чат пока не подключён ни к одной вакансии. Открой ссылку от модератора.');
    const titles = data.linked.map(s => `«${s.title}»`).join(', ');
    if (!data.list.length) return send(chatId, `Откликов на ${titles} пока нет.`);
    const lines = data.list.slice(0, 5).map(r => {
      const sub = data.linked.find(s => s.id === r.submissionId);
      return `👤 ${r.name} · @${r.telegram}\n«${sub ? sub.title : ''}»\n${r.message}\nНаписать: https://t.me/${r.telegram}`;
    });
    return send(chatId, `Последние отклики на ${titles}:\n\n${lines.join('\n\n')}`);
  }
  if (cmd === '/help') return send(chatId, isModerator(msg) ? moderatorHelp : userHelp);
  if (cmd === '/stop') {
    state.subscribers = state.subscribers.filter(x => x.chatId !== chatId); saveState();
    return send(chatId, 'Рассылка отключена. Чтобы снова подписаться — /start');
  }
  if (cmd === '/pending' && isModerator(msg)) return send(chatId, `Заявок на проверке: ${getPendingCount()}\n${SITE_URL}/admin/`);
  if (cmd === '/latest') {
    const list = getLatest();
    if (!list.length) return send(chatId, 'Опубликованных вакансий пока нет. Как появятся — пришлю новость.');
    const lines = list.map((v, i) => `${i + 1}. ${v.title} — ${v.employer} (${v.city})${v.pay ? ', ' + v.pay : ''}`);
    return send(chatId, 'Последние вакансии на сайте:\n\n' + lines.join('\n') + `\n\nВсе предложения: ${SITE_URL}/#home`);
  }
  return send(chatId, 'Не знаю такую команду. Напиши /help');
}

/* Запуск long polling. getPendingCount/getLatest/linkChat/getResponses — функции доступа к базе из server.js. */
function start({ getPendingCount, getLatest, linkChat, getResponses }) {
  if (!TOKEN) { console.log('Telegram-бот: выключен (нет TG_TOKEN в .env)'); return; }
  const hooks = { linkChat, getResponses };
  let offset = 0, stopped = false;
  async function poll() {
    while (!stopped) {
      try {
        const r = await callApi('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        if (!r.ok) throw new Error(r.description || 'getUpdates failed');
        for (const upd of r.result || []) {
          offset = upd.update_id + 1;
          if (upd.message) await handleMessage(upd.message, getPendingCount, getLatest, hooks).catch(e => console.warn('[tg]', e.message));
        }
      } catch (e) {
        console.warn('[tg] polling:', e.message);
        await new Promise(r2 => setTimeout(r2, 5000));
      }
    }
  }
  poll();
  console.log(`Telegram-бот: запущен (long polling)${MODERATOR_USERNAME ? ', модератор @' + MODERATOR_USERNAME : ', модератор не задан — добавь TG_MODERATOR_USERNAME в .env'}`);
}

module.exports = { start, notifyModerator, broadcast, send, handleMessage };
