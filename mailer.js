'use strict';
/* ПРОСТАРТ — отправка писем без внешних зависимостей (Node 18+).
   Транспорт задаётся в .env:
     MAIL_TRANSPORT = auto (по умолчанию) | smtp | log
       auto — smtp, если задан SMTP_HOST, иначе none (письмо не уходит, только запись в журнал);
       log  — тестовый режим: письмо пишется в MAIL_LOG_FILE и считается отправленным (для тестов);
       none — письмо не уходит, запись в журнал для диагностики.
     MAIL_FROM / MAIL_FROM_NAME / MAIL_REPLY_TO — отправитель и обратный адрес.
     SMTP_HOST / SMTP_PORT / SMTP_SECURE (ssl|tls|none) / SMTP_USER / SMTP_PASS.
   Письма-отклики организациям формируются в sendResponseEmail(). */
const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function isEmail(value) {
  const s = String(value == null ? '' : value).trim();
  return s.length <= 120 && EMAIL_RE.test(s);
}

function cleanHeader(value) {
  return String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function encodeHeader(value) {
  const s = cleanHeader(value);
  return /^[\x20-\x7E]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=';
}
function normalizeAddress(value) {
  const s = String(value == null ? '' : value).trim();
  return s.length <= 254 && EMAIL_RE.test(s) ? s : '';
}

function mailConfig() {
  const env = process.env;
  const transportRaw = String(env.MAIL_TRANSPORT || 'auto').trim().toLowerCase();
  const fromRaw = env.MAIL_FROM || env.SMTP_USER || '';
  const from = normalizeAddress(fromRaw) || 'no-reply@prostart.local';
  const fromName = cleanHeader(env.MAIL_FROM_NAME || 'ПРОСТАРТ');
  const replyTo = normalizeAddress(env.MAIL_REPLY_TO || from);
  let transport;
  if (transportRaw === 'smtp') transport = 'smtp';
  else if (transportRaw === 'log') transport = 'log';
  else if (transportRaw === 'auto') transport = env.SMTP_HOST ? 'smtp' : 'none';
  else transport = 'none';
  return { transport, from, fromName, replyTo };
}

function logFile() {
  return process.env.MAIL_LOG_FILE || path.join(__dirname, 'server-data', 'mail-outbox.log');
}
function writeLog(entry) {
  const file = logFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
  } catch (e) {
    console.error('[mail] не удалось записать журнал писем:', e.message);
  }
}

function buildMessage({ from, fromName, to, replyTo, subject, text }) {
  const domain = (normalizeAddress(from).split('@')[1] || 'localhost').toLowerCase();
  const headers = [
    `From: ${fromName ? encodeHeader(fromName) + ' ' : ''}<${from}>`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@${domain}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64'
  ];
  if (replyTo) headers.push(`Reply-To: <${replyTo}>`);
  const body = Buffer.from(String(text == null ? '' : text), 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').replace(/\r\n$/, '');
  return headers.join('\r\n') + '\r\n\r\n' + body;
}

/* ---------- минимальный SMTP-клиент (AUTH LOGIN/PLAIN, STARTTLS, implicit TLS) ---------- */
function smtpReader(socket) {
  let buffer = '', acc = [], queue = [], waiters = [], failure = null;
  const fail = err => {
    if (failure) return;
    failure = err;
    for (const w of waiters.splice(0)) w.reject(err);
  };
  const onData = chunk => {
    buffer += chunk.toString('utf8');
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      acc.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const resp = { code: Number(line.slice(0, 3)), text: acc.join('\n') };
        acc = [];
        const waiter = waiters.shift();
        if (waiter) waiter.resolve(resp); else queue.push(resp);
      }
    }
  };
  const onError = err => fail(err || new Error('SMTP: ошибка соединения'));
  const onClose = () => fail(new Error('SMTP: соединение закрыто'));
  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);
  return {
    next() {
      if (queue.length) return Promise.resolve(queue.shift());
      if (failure) return Promise.reject(failure);
      return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    },
    write(data) {
      return new Promise((resolve, reject) => {
        if (failure) return reject(failure);
        try { socket.write(data, err => (err ? reject(err) : resolve())); } catch (e) { reject(e); }
      });
    },
    detach() {
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
    }
  };
}

function smtpConfig() {
  const env = process.env;
  const host = String(env.SMTP_HOST || '').trim();
  const explicit = String(env.SMTP_SECURE || '').trim().toLowerCase();
  const port = Number(env.SMTP_PORT || 0) || (explicit === 'ssl' ? 465 : explicit === 'none' ? 25 : 587);
  let secure = explicit === 'starttls' || explicit === 'tls' ? 'tls' : explicit;
  if (!['ssl', 'tls', 'none'].includes(secure)) secure = port === 465 ? 'ssl' : port === 25 ? 'none' : 'tls';
  return {
    host, port, secure,
    user: String(env.SMTP_USER || ''),
    pass: String(env.SMTP_PASS || ''),
    timeout: Number(env.SMTP_TIMEOUT_MS || 15000)
  };
}

async function smtpCommand(reader, line, expect, label) {
  await reader.write(line + '\r\n');
  const res = await reader.next();
  if (!expect.includes(res.code)) throw new Error(`SMTP ${label}: ${res.text.replace(/\s+/g, ' ').slice(0, 200)}`);
  return res;
}

function smtpSend({ host, port, secure, user, pass, timeout, from, to, message }) {
  return new Promise((resolve, reject) => {
    let socket, reader, settled = false, timer = null;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try { if (socket) socket.destroy(); } catch { /* уже закрыт */ }
      if (err) reject(err); else resolve(value);
    };
    const arm = s => {
      socket = s;
      socket.setTimeout(timeout, () => finish(new Error('SMTP: таймаут соединения')));
      socket.once('error', err => finish(err));
    };
    const connect = () => {
      if (secure === 'ssl') arm(tls.connect({ host, port, servername: host, rejectUnauthorized: true }));
      else arm(net.connect({ host, port }));
    };
    connect();
    const run = async () => {
      await new Promise((res, rej) => {
        if (secure === 'ssl') {
          if (socket.encrypted && socket.authorized !== undefined && !socket.connecting) return res();
          socket.once('secureConnect', res);
        } else socket.once('connect', res);
        socket.once('error', rej);
      });
      reader = smtpReader(socket);
      let res = await reader.next();
      if (res.code !== 220) throw new Error('SMTP: приветствие: ' + res.text.slice(0, 160));
      const ehloName = (normalizeAddress(from).split('@')[1] || 'localhost').replace(/[^A-Za-z0-9.-]/g, '') || 'localhost';
      let ehlo = await smtpCommand(reader, 'EHLO ' + ehloName, [250], 'EHLO');
      if (secure === 'tls' && !socket.encrypted) {
        if (!/STARTTLS/i.test(ehlo.text)) throw new Error('SMTP: сервер не поддерживает STARTTLS');
        await smtpCommand(reader, 'STARTTLS', [220], 'STARTTLS');
        reader.detach();
        const plain = socket;
        socket = null;
        const secured = tls.connect({ socket: plain, servername: host, rejectUnauthorized: true });
        await new Promise((res, rej) => {
          secured.once('secureConnect', res);
          secured.once('error', rej);
        });
        socket = secured;
        socket.setTimeout(timeout, () => finish(new Error('SMTP: таймаут соединения')));
        socket.once('error', err => finish(err));
        reader = smtpReader(socket);
        ehlo = await smtpCommand(reader, 'EHLO ' + ehloName, [250], 'EHLO');
      }
      if (user) {
        if (/\bAUTH\b[^\n]*\bPLAIN\b/i.test(ehlo.text) && !/\bLOGIN\b/i.test(ehlo.text)) {
          const token = Buffer.from('\0' + user + '\0' + pass, 'utf8').toString('base64');
          await smtpCommand(reader, 'AUTH PLAIN ' + token, [235], 'AUTH');
        } else {
          await smtpCommand(reader, 'AUTH LOGIN', [334], 'AUTH');
          await smtpCommand(reader, Buffer.from(user, 'utf8').toString('base64'), [334], 'AUTH user');
          await smtpCommand(reader, Buffer.from(pass, 'utf8').toString('base64'), [235], 'AUTH pass');
        }
      }
      await smtpCommand(reader, `MAIL FROM:<${from}>`, [250], 'MAIL FROM');
      await smtpCommand(reader, `RCPT TO:<${to}>`, [250, 251], 'RCPT TO');
      await smtpCommand(reader, 'DATA', [354], 'DATA');
      const stuffed = message.replace(/\r?\n/g, '\r\n').split('\r\n').map(line => (line.startsWith('.') ? '.' + line : line)).join('\r\n');
      await reader.write(stuffed + '\r\n.\r\n');
      res = await reader.next();
      if (res.code !== 250) throw new Error('SMTP DATA: ' + res.text.replace(/\s+/g, ' ').slice(0, 200));
      try { await smtpCommand(reader, 'QUIT', [221], 'QUIT'); } catch { /* письмо уже принято */ }
      try { socket.end(); } catch { /* ignore */ }
    };
    timer = setTimeout(() => finish(new Error('SMTP: таймаут')), timeout + 5000);
    run().then(() => finish(null, { sent: true, transport: 'smtp' }), err => finish(err));
  });
}

/* Отправляет письмо. Никогда не бросает исключение: возвращает { sent, transport, error? }. */
async function sendMail({ to, subject, text }) {
  const recipient = normalizeAddress(to);
  if (!recipient) return { sent: false, transport: '', error: 'Некорректный email получателя' };
  const cfg = mailConfig();
  const cleanSubject = cleanHeader(subject);
  const entry = { at: new Date().toISOString(), to: recipient, from: cfg.from, subject: cleanSubject, text: String(text == null ? '' : text) };
  if (cfg.transport === 'log') {
    writeLog({ ...entry, transport: 'log' });
    return { sent: true, transport: 'log' };
  }
  if (cfg.transport === 'none') {
    writeLog({ ...entry, transport: 'none' });
    return { sent: false, transport: 'none', error: 'Почта не настроена: укажи SMTP_HOST и MAIL_TRANSPORT=smtp в .env' };
  }
  const sc = smtpConfig();
  if (!sc.host) {
    writeLog({ ...entry, transport: 'none' });
    return { sent: false, transport: 'none', error: 'SMTP_HOST не задан' };
  }
  try {
    const message = buildMessage({ from: cfg.from, fromName: cfg.fromName, to: recipient, replyTo: cfg.replyTo, subject: cleanSubject, text: entry.text });
    return await smtpSend({ ...sc, from: cfg.from, to: recipient, message });
  } catch (e) {
    console.error('[mail] SMTP:', e.message);
    return { sent: false, transport: 'smtp', error: e.message || 'ошибка SMTP' };
  }
}

/* Письмо организации/работодателю об отклике подростка: имя, @username и вакансия. */
function responseEmail({ to, vacancy, response, external = false, siteUrl = '' }) {
  const title = cleanHeader((vacancy && vacancy.title) || 'Вакансия');
  const employer = cleanHeader((vacancy && vacancy.employer) || '');
  const city = cleanHeader((vacancy && vacancy.city) || '');
  const name = cleanHeader((response && response.name) || '');
  const telegram = String((response && response.telegram) || '').replace(/^@+/, '');
  const message = String((response && response.message) || '');
  const subject = `Отклик на вакансию «${title}»${external ? ' (внешняя вакансия)' : ''} — ПРОСТАРТ`;
  const place = employer ? ` (${employer}${city ? ', ' + city : ''})` : '';
  const lines = [
    'Здравствуйте!', '',
    `На вакансию «${title}»${place} через сервис ПРОСТАРТ пришёл отклик.`, '',
    `Имя: ${name}`,
    `Telegram: @${telegram} — https://t.me/${telegram}`, '',
    'Сообщение:', message, '',
    `Ответить подростку можно в Telegram: https://t.me/${telegram}`,
    ...(vacancy && vacancy.gszUrl ? ['Карточка вакансии на ГСЗ: ' + String(vacancy.gszUrl)] : []),
    ...(external && vacancy && vacancy.sourceName ? ['Источник вакансии: ' + cleanHeader(vacancy.sourceName)] : []),
    '', '—', 'ПРОСТАРТ · ' + (siteUrl || 'https://prostart.by')
  ];
  return { to, subject, text: lines.join('\n') };
}

async function sendResponseEmail({ to, vacancy, response, external = false, siteUrl = '' }) {
  const mail = responseEmail({ to, vacancy, response, external, siteUrl });
  return sendMail(mail);
}

module.exports = { isEmail, sendMail, sendResponseEmail, responseEmail, buildMessage, mailConfig };
