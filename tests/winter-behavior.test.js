'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'winter.js');
assert.ok(fs.existsSync(file), 'Должен существовать контроллер winter.js');
const source = fs.readFileSync(file, 'utf8');
const start = source.indexOf('  // WINTER_PURE_START');
const end = source.indexOf('  // WINTER_PURE_END', start);
assert.ok(start >= 0 && end > start, 'Правила снега должны быть доступны для проверки');
const context = {};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

assert.equal(context.snowAllowed(false, false, false, '1'), true);
assert.equal(context.snowAllowed(false, false, false, null), true, 'Снег включён по умолчанию');
assert.equal(context.snowAllowed(true, false, false, '1'), false, 'Режим для слабовидящих останавливает снег');
assert.equal(context.snowAllowed(false, true, false, '1'), false, 'Reduced motion останавливает снег');
assert.equal(context.snowAllowed(false, false, true, '1'), false, 'Скрытая вкладка останавливает снег');
assert.equal(context.snowAllowed(false, false, false, '0'), false, 'Ручное отключение сохраняется');
assert.equal(context.snowCount(390), 24);
assert.equal(context.snowCount(679), 24);
assert.equal(context.snowCount(680), 36);
assert.equal(context.snowCount(1440), 36);
console.log('PASS: лимиты снега и все условия остановки');
