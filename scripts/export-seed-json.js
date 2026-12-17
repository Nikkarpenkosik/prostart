'use strict';
/* Экспортирует стартовый контент из data/seed-content.js в data/seed-content.json.
   JSON-копию читает PHP-версия бэкенда (api/lib/store.php), когда база создаётся с нуля.
   Запуск: node scripts/export-seed-json.js  (или npm run export-seed) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'data', 'seed-content.js'), 'utf8'), sandbox, { timeout: 1000 });
const seed = (sandbox.window && sandbox.window.SEED_CONTENT) || {};
const out = path.join(root, 'data', 'seed-content.json');
fs.writeFileSync(out, JSON.stringify(seed, null, 2) + '\n');
console.log('Готово: data/seed-content.json');
