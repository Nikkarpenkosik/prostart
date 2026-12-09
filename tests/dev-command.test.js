'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const devPath = path.join(__dirname, '..', 'dev.js');
assert.ok(fs.existsSync(devPath), 'Для preview нужен запуск через dev.js');
const { parseDevArgs } = require(devPath);
assert.deepEqual(parseDevArgs(['--host', '0.0.0.0', '--port', '7100']), { HOST: '0.0.0.0', PORT: '7100' });
assert.deepEqual(parseDevArgs(['--host=127.0.0.1', '--port=7200']), { HOST: '127.0.0.1', PORT: '7200' });
assert.throws(() => parseDevArgs(['--port', 'abc']), /порт/i);
console.log('PASS: dev-команда принимает host и port');
