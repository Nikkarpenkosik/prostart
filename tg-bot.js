'use strict';
/* ПРОСТАРТ — Telegram-бот @prostartbrsmbot.
   Работает внутри node server.js через long polling: отдельный хостинг и публичный IP не нужны.
   - Модератор (username из TG_MODERATOR_USERNAME): уведомления о новых заявках, решениях и откликах на внешние вакансии.
   - Организации: /start r_<токен> — подключение чата к заявке, /responses — отклики по ней.
   - Пользователи: /start — подписка на новости, /latest — последние вакансии, /stop — отписка.
   - Отклики в боте: /start v_<id> — пошаговый отклик (имя → @username → сообщение → «да»),
     /cancel — отмена. Черновик хранится в tg-bot.json → drafts. */
const https = require('https'), fs = require('fs'), path = require('path');

const TOKEN = process.env.TG_TOKEN || '';
const MODERATOR_USERNAME = (process.env.TG_MODERATOR_USERNAME || '').replace(/^@/, '').toLowerCase();
const SITE_URL = (process.env.SITE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const STATE_FILE = path.join(__dirname, 'server-data', 'tg-bot.json');
const DRAFT_TTL_MS = 30 * 60 * 1000;

let state = { moderatorChatId: null, subscribers: [], drafts: {} };
try {
  const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (saved && typeof saved === 'object') {
    state.moderatorChatId = saved.moderatorChatId ?? null;
    if (Array.isArray(saved.subscribers)) state.subscribers = saved.subscribers;
    if (saved.drafts && typeof saved.drafts === 'object' && !Array.isArray(saved.drafts)) state.drafts = saved.drafts;
  }
} catch { /* первый запуск */ }
function saveState() {
  try {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 2));
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
  } catch (e) { console.error('[tg] не удалось сохранить состояние:', e.message); }
}
function setDraft(chatId, draft) { state.drafts[String(chatId)] = draft; saveState(); }
function clearDraft(chatId) {
  const k = String(chatId);
  if (Object.prototype.hasOwnProperty.call(state.drafts, k)) { delete state.drafts[k]; saveState(); }
}
function draftIsFresh(draft) {
  const started = Date.parse(draft && draft.startedAt || '');
  return !Number.isFinite(started) || Date.now() - started <= DRAFT_TTL_MS;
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
function chatGone(r) {
  if (!r || typeof r !== 'object') return false;
  if (r.error_code === 403 || r.error_code === 404) return true;
  const desc = String(r.description || '').toLowerCase();
  return r.error_code === 400 && ['chat not found', 'user is deactivated', 'peer_id_invalid', 'bot was blocked by the user'].some(s => desc.includes(s));
}
async function broadcast(text) {
  for (const sub of [...state.subscribers]) {
    const r = await send(sub.chatId, text);
    if (chatGone(r)) { state.subscribers = state.subscribers.filter(x => x.chatId !== sub.chatId); saveState(); } // чат недоступен — больше не пишем
    await new Promise(r2 => setTimeout(r2, 120)); // бережём лимиты Telegram
  }
}

const userHelp = 'Привет! Я бот проекта ПРОСТАРТ ✨\n\nТы подписан(а) на новости: буду присылать новые вакансии, отряды и фото с сайта.\n\nКоманды:\n/latest — последние опубликованные вакансии\n/stop — отписаться от рассылки\n/help — эта справка\n\nОткликнуться на вакансию можно кнопкой «Откликнуться через бота» в её окне на сайте.';
const moderatorHelp = 'Режим модератора включён ✅\n\nСюда будут приходить новые заявки от организаций, уведомления о решениях и отклики на внешние вакансии (ГСЗ).\nМодерация: ' + SITE_URL + '/admin/\n\nКоманды:\n/pending — сколько заявок ждёт проверки\n/responses — последние 5 откликов\n/help — эта справка';
const isModerator = u => MODERATOR_USERNAME && ((u && u.from && u.from.username) || '').toLowerCase() === MODERATOR_USERNAME;

function responseLine(r) {
  const title = r.vacancyTitle || '', employer = r.employer || '';
  const head = title ? `«${title}»${employer ? ' — ' + employer : ''}\n` : '';
  const mark = r.kind === 'external' ? ' · внешняя (передать работодателю)' : '';
  return `👤 ${r.name} · @${r.telegram}${mark}\n${head}${r.message}\nНаписать: https://t.me/${r.telegram}`;
}

/* Куда уйдёт отклик — пояснение для шагов бота. */
function deliveryNote(vacancy) {
  if (vacancy.kind === 'org') {
    const email = String(vacancy.email || '').trim();
    if (email && vacancy.hasChat) return `Отклик уйдёт организации «${vacancy.employer}» на email ${email} и в Telegram.`;
    if (email) return `Отклик уйдёт на email организации: ${email}.`;
    if (vacancy.hasChat) return `Отклик уйдёт в Telegram организации «${vacancy.employer}».`;
    return 'Организация пока не указала email и не подключила Telegram — отклик сохранится, его передаст куратор ПРОСТАРТ.';
  }
  const src = vacancy.sourceName || 'источника';
  const ce = String(vacancy.contactEmail || '').trim();
  if (ce) return `Вакансия внешняя (сайт ${src}). Отклик уйдёт работодателю на email ${ce} и куратору ПРОСТАРТ.`;
  return `Вакансия внешняя (сайт ${src}) — отклик получит куратор ПРОСТАРТ и передаст работодателю.`;
}

async function handleDraftMessage(chatId, text, draft, from, hooks, sendMsg) {
  const vacancy = typeof hooks.resolveVacancy === 'function' ? await hooks.resolveVacancy(String(draft.vacancyId || '')) : null;
  if (!vacancy) {
    clearDraft(chatId);
    return sendMsg(chatId, 'Вакансия больше неактуальна — отклик не отправлен. Выбери другую в каталоге: ' + SITE_URL + '/#home');
  }
  const low = text.toLowerCase();
  if (low === 'отмена' || low === 'cancel') {
    clearDraft(chatId);
    return sendMsg(chatId, 'Хорошо, отклик отменён. Выбрать другую вакансию: ' + SITE_URL + '/#home');
  }
  const step = draft.step || 'name';
  if (step === 'name') {
    const name = text.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 60) return sendMsg(chatId, 'Имя должно быть от 2 до 60 символов. Напиши, как к тебе обращаться:');
    draft.name = name;
    const selfTg = String(from.username || '');
    if (/^[A-Za-z0-9_]{4,32}$/.test(selfTg)) {
      // @username читается из профиля Telegram автоматически — шаг с ручным вводом не нужен.
      draft.telegram = selfTg; draft.step = 'message'; setDraft(chatId, draft);
      return sendMsg(chatId, `Шаг 2. Твой Telegram — @${selfTg} (взяли из профиля Telegram). Напиши сообщение: пара слов о себе и почему тебе интересна эта вакансия (от 5 до 800 символов).`);
    }
    draft.step = 'telegram'; setDraft(chatId, draft);
    return sendMsg(chatId, 'Шаг 2. В профиле Telegram не указан @username — напиши username без @ (4–32 латинские буквы, цифры или _). Туда напишет организация или куратор.');
  }
  if (step === 'telegram') {
    const tg = text.replace(/^@+/, '');
    if (!/^[A-Za-z0-9_]{4,32}$/.test(tg)) return sendMsg(chatId, 'Не похоже на username Telegram. Пример: @ivan_teens (4–32 латинские буквы, цифры или _). Напиши ещё раз:');
    draft.telegram = tg; draft.step = 'message'; setDraft(chatId, draft);
    return sendMsg(chatId, 'Шаг 3. Сообщение: пара слов о себе и почему тебе интересна эта вакансия (от 5 до 800 символов).');
  }
  if (step === 'message') {
    const message = text.replace(/\r\n/g, '\n').trim();
    if (message.length < 5 || message.length > 800) return sendMsg(chatId, 'Сообщение должно быть от 5 до 800 символов. Напиши чуть подробнее:');
    draft.message = message; draft.step = 'confirm'; setDraft(chatId, draft);
    return sendMsg(chatId, `Проверь отклик:\n\nВакансия: «${vacancy.title}»\n${vacancy.employer} · ${vacancy.city}\nИмя: ${draft.name}\nTelegram: @${draft.telegram}\nСообщение: ${draft.message}\n\n${deliveryNote(vacancy)}\nПодтверждая, ты соглашаешься передать организации имя, @username и сообщение.\nОтправляем? Напиши «да» или «нет».`);
  }
  if (step === 'confirm') {
    if (['нет', 'no', 'отмена', 'cancel', '-'].includes(low)) {
      clearDraft(chatId);
      return sendMsg(chatId, 'Хорошо, отклик не отправлен. Выбрать другую вакансию: ' + SITE_URL + '/#home');
    }
    if (!['да', 'yes', 'ok', '+', 'отправить', 'отправляй', 'согласен', 'согласна'].includes(low)) {
      return sendMsg(chatId, 'Напиши «да», чтобы отправить отклик, или «нет», чтобы отменить.');
    }
    let res;
    try {
      if (typeof hooks.saveBotResponse !== 'function') throw new Error('Сохранение отклика недоступно');
      res = await hooks.saveBotResponse(vacancy, draft);
    } catch (e) {
      clearDraft(chatId);
      if (e && e.status === 404) return sendMsg(chatId, 'Вакансия уже снята с публикации — отклик не отправлен.');
      throw e;
    }
    clearDraft(chatId);
    if (res.kind === 'org') {
      const employer = vacancy.employer;
      if (res.emailSent && res.telegramDelivered) return sendMsg(chatId, `✅ Отклик отправлен организации «${employer}»: на email и в Telegram. Она напишет тебе в Telegram @${draft.telegram}.`);
      if (res.emailSent) return sendMsg(chatId, `✅ Отклик отправлен организации «${employer}» на email. Она напишет тебе в Telegram @${draft.telegram}.`);
      if (res.telegramDelivered) return sendMsg(chatId, `✅ Отклик отправлен организации «${employer}» в Telegram. Она напишет тебе в Telegram @${draft.telegram}.`);
      return sendMsg(chatId, `✅ Отклик сохранён. Организация не указала email и пока не подключила Telegram — куратор ПРОСТАРТ передаст ей отклик и напишет тебе в Telegram @${draft.telegram}.`);
    }
    if (res.emailSent) return sendMsg(chatId, `✅ Отклик отправлен работодателю на email и передан куратору ПРОСТАРТ. Он напишет тебе в Telegram @${draft.telegram}, если понадобится уточнить детали.`);
    return sendMsg(chatId, `✅ Отклик сохранён и передан куратору ПРОСТАРТ. Он передаст его работодателю (сайт ${vacancy.sourceName}) и напишет тебе в Telegram @${draft.telegram}, если понадобится уточнить детали.`);
  }
  clearDraft(chatId);
  return sendMsg(chatId, 'Что-то пошло не так. Начни заново: открой вакансию на сайте и нажми «Откликнуться через бота».');
}

async function handleMessage(msg, getPendingCount, getLatest, hooks = {}) {
  const chatId = msg.chat.id, text = (msg.text || '').trim();
  if (chatId == null || !text) return;
  const from = msg.from && typeof msg.from === 'object' ? msg.from : {};
  const sendMsg = typeof hooks.send === 'function' ? hooks.send : send;

  if (!text.startsWith('/')) {
    const draft = state.drafts[String(chatId)];
    if (!draft) return;
    if (!draftIsFresh(draft)) {
      clearDraft(chatId);
      return sendMsg(chatId, 'Черновик отклика устарел. Открой вакансию на сайте и нажми «Откликнуться через бота» заново.');
    }
    return handleDraftMessage(chatId, text, draft, from, hooks, sendMsg);
  }
  const parts = text.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();
  const arg = parts[1] || '';
  if (cmd === '/start') {
    // Отклик через бота: https://t.me/<bot>?start=v_<id> (заявка организации или внешняя вакансия из фида).
    if (arg.startsWith('v_')) {
      const vacancy = typeof hooks.resolveVacancy === 'function' ? await hooks.resolveVacancy(arg.slice(2)) : null;
      if (!vacancy) {
        clearDraft(chatId);
        return sendMsg(chatId, 'Вакансия не найдена или уже снята с публикации. Открой актуальную в каталоге: ' + SITE_URL + '/#home');
      }
      setDraft(chatId, { vacancyId: vacancy.id, kind: vacancy.kind, step: 'name', name: '', telegram: '', message: '', startedAt: new Date().toISOString() });
      return sendMsg(chatId, `📝 Отклик на «${vacancy.title}»\n${vacancy.employer} · ${vacancy.city}\n\n${deliveryNote(vacancy)}\n\nШаг 1. Как тебя зовут? Напиши имя (от 2 до 60 символов).\nОтменить: /cancel`);
    }
    clearDraft(chatId);
    // Подключение чата организации к заявке: https://t.me/<bot>?start=r_<token>.
    if (arg.startsWith('r_')) {
      const token = arg.slice(2);
      const res = hooks.linkChat && /^[a-f0-9]{16}$/.test(token) ? hooks.linkChat(token, chatId, from.username || '') : { result: 'missing' };
      if (res.result === 'missing') return sendMsg(chatId, 'Ссылка для подключения недействительна или устарела. Попроси у модератора новую.');
      if (res.result === 'conflict') return sendMsg(chatId, 'Эта вакансия уже подключена к другому чату. Если это ошибка — напиши модератору.');
      const sub = res.sub || {};
      const tail = sub.status === 'approved' ? '' : '\n\n⏳ Заявка ещё на проверке — отклики начнут приходить после публикации.';
      return sendMsg(chatId, `✅ Чат подключён к вакансии «${sub.title}».\nСюда будут приходить отклики подростков: имя, @username и сообщение — сможешь ответить им в Telegram.\n\nКоманды:\n/responses — последние отклики\n/help — справка${tail}`);
    }
    if (isModerator(msg)) {
      state.moderatorChatId = chatId; saveState();
      return sendMsg(chatId, moderatorHelp);
    }
    if (!state.subscribers.some(x => String(x.chatId) === String(chatId))) {
      state.subscribers.push({ chatId, username: from.username || '', since: new Date().toISOString() });
      saveState();
    }
    return sendMsg(chatId, userHelp);
  }
  if (cmd === '/cancel') {
    if (Object.prototype.hasOwnProperty.call(state.drafts, String(chatId))) {
      clearDraft(chatId);
      return sendMsg(chatId, 'Отклик отменён. Выбрать вакансию: ' + SITE_URL + '/#home');
    }
    return sendMsg(chatId, 'Сейчас нет начатого отклика. Открой вакансию на сайте и нажми «Откликнуться через бота».');
  }
  if (cmd === '/responses') {
    const data = hooks.getResponses ? await hooks.getResponses(chatId) : { linked: [], list: [] };
    if (!data.linked.length) {
      if (isModerator(msg) && typeof hooks.getLatestResponses === 'function') {
        const latest = (await hooks.getLatestResponses(5)) || [];
        if (!latest.length) return sendMsg(chatId, 'Откликов пока нет.');
        return sendMsg(chatId, `Последние отклики (включая внешние вакансии):\n\n${latest.map(responseLine).join('\n\n')}`);
      }
      return sendMsg(chatId, 'Этот чат пока не подключён ни к одной вакансии. Открой ссылку от модератора.');
    }
    const titles = data.linked.map(s => `«${s.title}»`).join(', ');
    if (!data.list.length) return sendMsg(chatId, `Откликов на ${titles} пока нет.`);
    const lines = data.list.slice(0, 5).map(r => {
      const sub = data.linked.find(s => s.id === r.submissionId);
      return `👤 ${r.name} · @${r.telegram}\n«${sub ? sub.title : (r.vacancyTitle || '')}»\n${r.message}\nНаписать: https://t.me/${r.telegram}`;
    });
    return sendMsg(chatId, `Последние отклики на ${titles}:\n\n${lines.join('\n\n')}`);
  }
  if (cmd === '/help') return sendMsg(chatId, isModerator(msg) ? moderatorHelp : userHelp);
  if (cmd === '/stop') {
    state.subscribers = state.subscribers.filter(x => String(x.chatId) !== String(chatId)); saveState();
    return sendMsg(chatId, 'Рассылка отключена. Чтобы снова подписаться — /start');
  }
  if (cmd === '/pending' && isModerator(msg)) return sendMsg(chatId, `Заявок на проверке: ${getPendingCount()}\n${SITE_URL}/admin/`);
  if (cmd === '/latest') {
    const list = getLatest();
    if (!list.length) return sendMsg(chatId, 'Опубликованных вакансий пока нет. Как появятся — пришлю новость.');
    const lines = list.map((v, i) => `${i + 1}. ${v.title} — ${v.employer} (${v.city})${v.pay ? ', ' + v.pay : ''}`);
    return sendMsg(chatId, 'Последние вакансии на сайте:\n\n' + lines.join('\n') + `\n\nВсе предложения: ${SITE_URL}/#home`);
  }
  return sendMsg(chatId, 'Не знаю такую команду. Напиши /help');
}

/* Запуск long polling. getPendingCount/getLatest/linkChat/getResponses/resolveVacancy/saveBotResponse/getLatestResponses — функции доступа к базе из server.js. */
function start(hooks = {}) {
  if (!TOKEN) { console.log('Telegram-бот: выключен (нет TG_TOKEN в .env)'); return; }
  let offset = 0, stopped = false;
  async function poll() {
    while (!stopped) {
      try {
        const r = await callApi('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        if (!r.ok) throw new Error(r.description || 'getUpdates failed');
        for (const upd of r.result || []) {
          offset = upd.update_id + 1;
          if (upd.message) await handleMessage(upd.message, hooks.getPendingCount, hooks.getLatest, hooks).catch(e => console.warn('[tg]', e.message));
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
