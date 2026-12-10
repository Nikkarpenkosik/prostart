'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'admin', 'admin.js'), 'utf8');
const start = source.indexOf('  function posterToDataUrl(file)');
const end = source.indexOf('\n  function pdfToDataUrl(file)', start);
assert.ok(start >= 0 && end > start, 'Для плакатов нужна отдельная обработка без обрезки 4:3');
const calls = [];
let width = 808, height = 1024;
class FileReader {
  readAsDataURL() { this.result = 'data:image/png;base64,fixture'; this.onload(); }
}
class Image {
  set src(value) { this.width = width; this.height = height; this.onload(); }
}
const context = {
  FileReader, Image,
  document: { createElement(tag) {
    assert.equal(tag, 'canvas');
    return { width: 0, height: 0,
      getContext: () => ({ drawImage: (...args) => calls.push(args) }),
      toDataURL: (type, quality) => { assert.equal(type, 'image/jpeg'); assert.equal(quality, 0.88); return 'data:image/jpeg;base64,fixture'; }
    };
  } }
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

(async () => {
  await context.posterToDataUrl({ type: 'image/png' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(1), [0, 0, 808, 1024], 'Вертикальный плакат нельзя обрезать или растягивать');
  width = 3232; height = 4096;
  await context.posterToDataUrl({ type: 'image/webp' });
  const resized = calls[1];
  assert.equal(resized[4], 1600, 'Длинная сторона ограничивается 1600 пикселями');
  assert.ok(Math.abs(resized[3] / resized[4] - 808 / 1024) < 0.001, 'При уменьшении сохраняются пропорции');
  await assert.rejects(context.posterToDataUrl({ type: 'image/gif' }), /JPG, PNG или WebP/);
  console.log('PASS: плакаты сохраняют пропорции и уменьшаются только при необходимости');
})().catch(error => { console.error(error); process.exitCode = 1; });
