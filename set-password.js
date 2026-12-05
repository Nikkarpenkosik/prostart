'use strict';
/* Создать администратора или сменить пароль:  node set-password.js [логин] */
const readline = require('readline');
const { hashPassword, loadUsers, saveUsers, passwordProblem } = require('./auth');

function ask(question, hidden) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = s => { if (s.includes(question)) process.stdout.write(s); else process.stdout.write(''); };
    }
    rl.question(question, answer => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer); });
  });
}
(async () => {
  const login = (process.argv[2] || await ask('Логин: ')).trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(login)) { console.error('Логин: 3–32 символа, латиница, цифры, _ . -'); process.exit(1); }
  const p1 = await ask('Новый пароль (не короче 10, буквы и цифры): ', true);
  const problem = passwordProblem(p1);
  if (problem) { console.error(problem); process.exit(1); }
  const p2 = await ask('Повтори пароль: ', true);
  if (p1 !== p2) { console.error('Пароли не совпадают.'); process.exit(1); }
  const users = loadUsers();
  const existing = users.find(u => u.login === login);
  if (existing) { existing.hash = hashPassword(p1); existing.mustChange = false; }
  else users.push({ login, hash: hashPassword(p1), mustChange: false, createdAt: new Date().toISOString() });
  saveUsers(users);
  console.log(existing ? `Пароль пользователя «${login}» обновлён.` : `Пользователь «${login}» создан.`);
})();
