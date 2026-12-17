/*
 * Сборка офлайн-данных для Flutter-приложения из публичных данных сайта.
 * Запуск: node scripts/build-mobile-data.js  (или npm run build:mobile-data)
 *
 * Скрипт читает data/*.js (окружение window, как в браузере) и пишет JSON в mobile/assets/data/.
 * Приложение использует эти файлы как стартовый кэш, пока не загрузит свежие данные с сайта.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'mobile', 'assets', 'data');

function loadWindow(relFile, keys) {
  const file = path.join(ROOT, relFile);
  const code = fs.readFileSync(file, 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInNewContext(code, sandbox, { filename: relFile, timeout: 5000 });
  const out = {};
  for (const key of keys) {
    if (sandbox.window[key] === undefined) throw new Error(`${relFile}: не найдено window.${key}`);
    out[key] = JSON.parse(JSON.stringify(sandbox.window[key]));
  }
  return out;
}

function main() {
  const feed = loadWindow('data/vacancies.js', ['VACANCY_FEED']).VACANCY_FEED;
  const detachments = loadWindow('data/detachment-vacancies.js', ['DETACHMENT_VACANCIES']).DETACHMENT_VACANCIES;
  const jobs = loadWindow('data/jobs.js', ['APP_DATA']).APP_DATA;
  const seed = loadWindow('data/seed-content.js', ['SEED_CONTENT']).SEED_CONTENT;
  const news = loadWindow('data/news.js', ['PROSTART_NEWS']).PROSTART_NEWS;

  if (!Array.isArray(feed.items) || !feed.items.length) throw new Error('Лента вакансий пуста');
  if (!Array.isArray(detachments) || !detachments.length) throw new Error('Перечень студотрядов пуст');
  if (!Array.isArray(jobs.detachments) || !jobs.detachments.length) throw new Error('Профили студотрядов пусты');

  const fallback = {
    gallery: seed.gallery || [],
    volunteers: seed.volunteers || [],
    volunteerCampaigns: seed.volunteerCampaigns || [],
    documents: seed.documents || [],
    news: news || [],
    profiles: jobs.detachments,
    rightsTopics: jobs.rightsTopics || [],
    catalogCategories: jobs.catalogCategories || [],
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const write = (name, value) => {
    const target = path.join(OUT_DIR, name);
    fs.writeFileSync(target, JSON.stringify(value, null, 1) + '\n', 'utf8');
    return `${name}: ${fs.statSync(target).size} байт`;
  };

  const results = [
    write('vacancies.json', feed),
    write('detachment_vacancies.json', detachments),
    write('site_fallback.json', fallback),
  ];
  console.log(results.join('\n'));
  console.log(`Вакансий: ${feed.items.length}; вакансий студотрядов: ${detachments.length}; отрядов в галерее: ${fallback.gallery.length}.`);
}

main();
