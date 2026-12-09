'use strict';
/* Запуск preview с поддержкой npm run dev -- --host ... --port ... */
function parseDevArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index++) {
    const match = /^--(host|port)(?:=(.*))?$/.exec(argv[index]);
    if (!match) throw new Error(`Неизвестный аргумент: ${argv[index]}`);
    const value = match[2] === undefined ? argv[++index] : match[2];
    if (!value) throw new Error(`Укажите значение --${match[1]}`);
    if (match[1] === 'port') {
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error('Некорректный порт');
      result.PORT = value;
    } else result.HOST = value;
  }
  return result;
}

if (require.main === module) {
  Object.assign(process.env, parseDevArgs(process.argv.slice(2)));
  require('./server.js');
}

module.exports = { parseDevArgs };
