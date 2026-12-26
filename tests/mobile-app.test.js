'use strict';
/*
 * Проверка мобильного Flutter-приложения ПРОСТАРТ:
 * - офлайн-данные в mobile/assets/data совпадают с data/*.js сайта (npm run build:mobile-data);
 * - настроены Android (имя, пакет, разрешения, иконки) и iOS (имя, bundle id, иконки);
 * - на месте исходники, шрифты, тесты и инструкция.
 * Запуск: node tests/mobile-app.test.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const exists = (rel) => fs.existsSync(path.join(root, rel));

function windowValue(relFile, key) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInNewContext(read(relFile), sandbox, { filename: relFile, timeout: 5000 });
  assert.ok(sandbox.window[key] !== undefined, `${relFile}: нет window.${key}`);
  return JSON.parse(JSON.stringify(sandbox.window[key]));
}

// --- pubspec и зависимости ---
const pubspec = read('mobile/pubspec.yaml');
assert.match(pubspec, /^name:\s*prostart_mobile$/m, 'Имя пакета prostart_mobile');
assert.match(pubspec, /^version:\s*1\.0\.0\+1$/m, 'Версия приложения 1.0.0+1');
for (const dep of ['flutter_localizations', 'material_ui', 'cupertino_ui', 'http', 'shared_preferences', 'url_launcher']) {
  assert.match(pubspec, new RegExp(`^\\s+${dep}:`, 'm'), `В pubspec.yaml нет зависимости ${dep}`);
}
for (const asset of ['assets/data/', 'assets/images/', 'assets/icon/app_icon.png']) {
  assert.ok(pubspec.includes(asset), `В pubspec.yaml не подключены ассеты ${asset}`);
}
assert.match(pubspec, /- family: Manrope/, 'Шрифт Manrope');
assert.match(pubspec, /- family: Onest/, 'Шрифт Onest');
for (const font of ['manrope_latin_400.ttf', 'manrope_cyrillic_400.ttf', 'onest_latin_700.ttf', 'onest_cyrillic_700.ttf']) {
  assert.ok(exists(`mobile/assets/fonts/${font}`), `Нет шрифта mobile/assets/fonts/${font}`);
}
assert.ok(exists('mobile/assets/icon/app_icon.png'), 'Нет исходной иконки приложения');
assert.ok(exists('mobile/assets/images/brand_mark.png'), 'Нет логотипа для интерфейса');
for (const image of ['brsm_logo.png', 'belarus_flag.webp', 'belarus_ornament.png', 'winter_forest.png']) {
  assert.ok(exists(`mobile/assets/images/${image}`), `Нет ассета оформления mobile/assets/images/${image}`);
}
assert.ok(read('mobile/lib/widgets/winter_backdrop.dart').includes('winter_forest.png'), 'Зимний фон использует winter_forest.png');
assert.ok(read('mobile/lib/logic.dart').includes('maxAge'), 'Фильтр вакансий учитывает maxAge (границу «до N лет»)');
assert.ok(read('mobile/lib/logic.dart').includes('isTeenSuitable'), 'Фильтр вакансий отсекает предложения не для 14–18 лет');

// --- офлайн-данные совпадают с данными сайта ---
const feed = windowValue('data/vacancies.js', 'VACANCY_FEED');
const detachments = windowValue('data/detachment-vacancies.js', 'DETACHMENT_VACANCIES');
const jobs = windowValue('data/jobs.js', 'APP_DATA');
const seed = windowValue('data/seed-content.js', 'SEED_CONTENT');
const news = windowValue('data/news.js', 'PROSTART_NEWS');

assert.deepEqual(
  readJson('mobile/assets/data/vacancies.json'),
  feed,
  'mobile/assets/data/vacancies.json устарел — запустите npm run build:mobile-data',
);
assert.deepEqual(
  readJson('mobile/assets/data/detachment_vacancies.json'),
  detachments,
  'mobile/assets/data/detachment_vacancies.json устарел — запустите npm run build:mobile-data',
);
assert.deepEqual(
  readJson('mobile/assets/data/site_fallback.json'),
  {
    gallery: seed.gallery || [],
    volunteers: seed.volunteers || [],
    volunteerCampaigns: seed.volunteerCampaigns || [],
    documents: seed.documents || [],
    news,
    profiles: jobs.detachments,
    rightsTopics: jobs.rightsTopics || [],
    catalogCategories: jobs.catalogCategories || [],
  },
  'mobile/assets/data/site_fallback.json устарел — запустите npm run build:mobile-data',
);
assert.ok(feed.items.length >= 30, 'В офлайн-ленте должны быть реальные вакансии');
assert.ok(detachments.length >= 80, 'В офлайн-перечне должны быть вакансии студотрядов');

// --- Android ---
const gradle = read('mobile/android/app/build.gradle.kts');
assert.match(gradle, /namespace\s*=\s*"by\.prostart\.app"/, 'Android namespace by.prostart.app');
assert.match(gradle, /applicationId\s*=\s*"by\.prostart\.app"/, 'Android applicationId by.prostart.app');
assert.ok(exists('mobile/android/app/src/main/kotlin/by/prostart/app/MainActivity.kt'), 'MainActivity в пакете by.prostart.app');
assert.ok(!exists('mobile/android/app/src/main/kotlin/by/prostart/prostart_mobile/MainActivity.kt'), 'Старый пакет MainActivity должен быть удалён');
assert.match(read('mobile/android/app/src/main/kotlin/by/prostart/app/MainActivity.kt'), /^package by\.prostart\.app$/m);

const manifest = read('mobile/android/app/src/main/AndroidManifest.xml');
assert.ok(manifest.includes('android.permission.INTERNET'), 'Разрешение INTERNET для загрузки данных сайта');
assert.ok(manifest.includes('android:label="ПРОСТАРТ"'), 'Название приложения на Android — ПРОСТАРТ');
assert.ok(manifest.includes('android:scheme="https"'), 'queries для открытия https-ссылок (url_launcher)');
assert.ok(manifest.includes('android:scheme="tel"'), 'queries для звонков по tel: (url_launcher)');
for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  assert.ok(exists(`mobile/android/app/src/main/res/mipmap-${density}/ic_launcher.png`), `Нет иконки Android mipmap-${density}`);
}
const launchBg = read('mobile/android/app/src/main/res/drawable/launch_background.xml');
assert.ok(launchBg.includes('@drawable/launch_icon'), 'На заставке Android должна быть фирменная эмблема приложения');
assert.ok(exists('mobile/android/app/src/main/res/drawable-nodpi/launch_icon.png'), 'Нет растровой эмблемы заставки Android');
assert.ok(!exists('mobile/android/local.properties'), 'local.properties не должен попадать в репозиторий');

// --- iOS ---
const plist = read('mobile/ios/Runner/Info.plist');
assert.ok(plist.includes('<key>CFBundleDisplayName</key>') && plist.includes('<string>ПРОСТАРТ</string>'), 'Название приложения на iOS — ПРОСТАРТ');
assert.ok(plist.includes('<key>LSApplicationQueriesSchemes</key>') && plist.includes('<string>tel</string>'), 'iOS: разрешённые схемы ссылок');
const pbxproj = read('mobile/ios/Runner.xcodeproj/project.pbxproj');
assert.ok(pbxproj.includes('PRODUCT_BUNDLE_IDENTIFIER = by.prostart.app;'), 'iOS bundle id by.prostart.app');
assert.ok(!pbxproj.includes('by.prostart.prostartMobile'), 'Старый bundle id iOS должен быть заменён');
assert.ok(exists('mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-1024x1024@1x.png'), 'Нет иконки iOS 1024x1024');
const iosLaunch = path.join(root, 'mobile/ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage@3x.png');
assert.ok(fs.statSync(iosLaunch).size > 500, 'Для iPhone должна быть фирменная заставка LaunchImage');
const iosStoryboard = read('mobile/ios/Runner/Base.lproj/LaunchScreen.storyboard');
assert.ok(iosStoryboard.includes('red="0.1098039216"') && iosStoryboard.includes('green="0.4705882353"'), 'Заставка iPhone оформлена фирменным зелёным');
assert.ok(exists('mobile/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), 'У Android должна быть адаптивная иконка');
assert.ok(exists('mobile/android/app/src/main/res/values-v31/styles.xml'), 'У Android 12+ должен быть фирменный splash screen');

// --- исходники и тесты ---
for (const file of ['main.dart', 'app.dart', 'models.dart', 'logic.dart', 'theme.dart', 'region_geometry.dart']) {
  assert.ok(exists(`mobile/lib/${file}`), `Нет mobile/lib/${file}`);
}
const regionGeometry = read('mobile/lib/region_geometry.dart');
assert.equal((regionGeometry.match(/key: '/g) || []).length, 7, 'В приложении 6 областей и Минск на карте');
for (const key of ['brest', 'vitebsk', 'gomel', 'grodno', 'minsk-region', 'minsk-city', 'mogilev']) {
  assert.ok(regionGeometry.includes(`key: '${key}'`), `В геометрии карты нет региона ${key}`);
}
const mapWidget = read('mobile/lib/widgets/belarus_region_map.dart');
assert.ok(mapWidget.includes('CustomPainter'), 'Карта Беларуси рисуется нативно через CustomPainter');
assert.ok(mapWidget.includes("Key('belarus-region-map')"), 'У карты есть ключ для тестов и касаний');
assert.ok(mapWidget.includes('disableAnimations'), 'Карта и чипы уважают системное уменьшение движения');
assert.ok(read('mobile/lib/screens/jobs_screen.dart').includes('RegionPickerCard'), 'Карта подключена к экрану вакансий');
assert.ok(read('mobile/lib/logic.dart').includes('regionForVacancy'), 'Регион вакансии определяется в логике приложения');
for (const file of ['data/api_service.dart', 'data/app_state.dart', 'utils/links.dart', 'widgets/common.dart', 'widgets/ai_sheet.dart', 'widgets/vacancy_card.dart', 'screens/root_shell.dart', 'screens/home_screen.dart', 'screens/jobs_screen.dart', 'screens/job_detail_screen.dart', 'screens/detachments_screen.dart', 'screens/profile_screen.dart', 'screens/volunteer_screen.dart', 'screens/more_screen.dart', 'screens/my_applications_screen.dart', 'screens/rights_screen.dart', 'screens/activity_screen.dart', 'screens/documents_screen.dart', 'screens/news_screen.dart', 'screens/submit_screen.dart', 'screens/about_screen.dart']) {
  assert.ok(exists(`mobile/lib/${file}`), `Нет mobile/lib/${file}`);
}
const api = read('mobile/lib/data/api_service.dart');
assert.ok(api.includes("https://prostart-brsm.xyz"), 'Базовый адрес сайта по умолчанию');
assert.ok(api.includes('PROSTART_SITE_URL'), 'Адрес сайта можно переопределить через --dart-define=PROSTART_SITE_URL');
assert.ok(api.includes('/api/public') && api.includes('/api/submissions') && api.includes('/api/ai/explain') && api.includes('/data/vacancies.js'), 'Используются публичные адреса сайта');
assert.ok(exists('mobile/test/logic_test.dart') && exists('mobile/test/widget_test.dart') && exists('mobile/test/fake_api.dart'), 'Нет тестов Flutter');
assert.ok(read('mobile/README.md').includes('flutter build apk'), 'Инструкция по сборке в mobile/README.md');

// --- скачивание приложения с сайта ---
const siteHtml = read('index.html');
assert.ok(siteHtml.includes('id="appDownload"'), 'На сайте есть блок скачивания мобильного приложения');
assert.match(siteHtml, /<section class="page-view" data-page="app" id="page-app">/, 'Скачивание приложения вынесено в отдельную вкладку');
assert.match(siteHtml, /<button class="nav-link" data-nav="app" type="button">Приложение<\/button>/, 'В навигации есть вкладка приложения');
assert.match(siteHtml, /<button data-nav="app" type="button">Приложение<\/button>/, 'В подвале есть ссылка на вкладку приложения');
assert.ok(siteHtml.includes('app-device-label">iPhone'), 'На странице приложения есть образ iPhone');
assert.ok(siteHtml.includes('app-device-label">Android'), 'На странице приложения есть образ Android');
assert.ok(siteHtml.includes('href="downloads/prostart-android.apk"'), 'Ссылка на APK ведёт на локальный файл');
assert.ok(siteHtml.includes('href="downloads/prostart-ios-unsigned.ipa"'), 'Ссылка на IPA ведёт на локальный файл');
assert.ok(siteHtml.includes('Sideloadly'), 'На сайте есть краткий гайд по установке через Sideloadly');
assert.match(siteHtml, /<a[^>]+download[^>]+href="downloads\/prostart-android\.apk"/, 'APK скачивается по нажатию');
assert.match(siteHtml, /<a[^>]+download[^>]+href="downloads\/prostart-ios-unsigned\.ipa"/, 'IPA скачивается по нажатию');
for (const [file, minSize] of [['downloads/prostart-android.apk', 10_000_000], ['downloads/prostart-ios-unsigned.ipa', 1_000_000]]) {
  assert.ok(exists(file), `Нет файла ${file}`);
  assert.ok(fs.statSync(path.join(root, file)).size > minSize, `${file} выглядит пустым или повреждённым`);
}
assert.match(read('server.js'), /PUBLIC_TOP = new Set\(\[[^\]]*'downloads'/s, 'Node-сервер отдаёт каталог downloads');
assert.match(read('router.php'), /\$publicTop = \[[^\]]*'downloads'/s, 'PHP-роутер отдаёт каталог downloads');
assert.ok(read('app.js').includes('data-scroll'), 'Кнопка «Приложение» в подвале ведёт к блоку скачивания');

// --- скрипты npm ---
const pkg = readJson('package.json');
assert.ok(pkg.scripts['build:mobile-data'], 'npm-скрипт build:mobile-data');
assert.ok(pkg.scripts.test.includes('tests/mobile-app.test.js'), 'tests/mobile-app.test.js включён в npm test');

console.log('OK: мобильное приложение — данные, конфиги Android/iOS и исходники согласованы.');
