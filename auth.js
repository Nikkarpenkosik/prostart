'use strict';
/* Пароли и пользователи. Используется сервером и скриптом set-password.js. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DATA_DIR = path.join(__dirname, 'server-data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored) {
  try {
    const [alg, s, h] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const hb = Buffer.from(h, 'base64');
    const test = crypto.scryptSync(String(pw), Buffer.from(s, 'base64'), hb.length);
    return crypto.timingSafeEqual(test, hb);
  } catch { return false; }
}
function loadUsers() {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return []; }
}
function saveUsers(users) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, USERS_FILE);
}
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Пароль должен быть не короче 10 символов.';
  if (pw.length > 128) return 'Пароль слишком длинный.';
  if (!/[A-Za-zА-Яа-яЁё]/.test(pw) || !/\d/.test(pw)) return 'Пароль должен содержать буквы и цифры.';
  return '';
}
module.exports = { hashPassword, verifyPassword, loadUsers, saveUsers, passwordProblem, DATA_DIR };
