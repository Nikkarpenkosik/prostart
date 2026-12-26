/// Чистая логика приложения: фильтры каталога, склонения, лента новостей, статусы.
/// Вынесена отдельно, чтобы покрывать тестами без Flutter-виджетов.
library;

import 'dart:convert';

import 'models.dart';

/// Имя Telegram-бота по умолчанию для откликов `?start=v_<id>`.
const String kDefaultBotUsername = 'prostartbrsmbot';

/// Проверяет имя бота и возвращает безопасное значение (или бота по умолчанию).
String normalizeBotUsername(String value) {
  final trimmed = value.trim();
  return RegExp(r'^[A-Za-z0-9_]{4,32}$').hasMatch(trimmed) ? trimmed : kDefaultBotUsername;
}

/// Deep-link для отклика через Telegram-бота: `https://t.me/<bot>?start=v_<id>`.
String? vacancyBotStartUrl(String vacancyId, {String botUsername = kDefaultBotUsername}) {
  final id = vacancyId.trim();
  if (!RegExp(r'^[A-Za-z0-9_-]{1,46}$').hasMatch(id)) return null;
  return 'https://t.me/${normalizeBotUsername(botUsername)}?start=v_$id';
}

/// Объединяет ленту вакансий с вакансиями, одобренными модератором на сайте.
List<Vacancy> mergeVacancies(List<Vacancy> feed, List<Vacancy> approved) {
  final result = <Vacancy>[];
  final seen = <String>{};
  for (final vacancy in [...feed, ...approved]) {
    if (vacancy.id.isEmpty || !seen.add(vacancy.id)) continue;
    result.add(vacancy);
  }
  return result;
}

/// Подходит ли вакансия подросткам 14–18 лет в принципе.
/// Отсекаем только явно неподходящие: «с 18+» (minAge > 18), «до 14» (maxAge < 14)
/// и противоречивые границы. Неизвестный возраст (`null`) не отсекаем.
bool isTeenSuitable(Vacancy vacancy) {
  final min = vacancy.minAge;
  final max = vacancy.maxAge;
  if (min != null && min > 18) return false;
  if (max != null && max < 14) return false;
  if (min != null && max != null && min > max) return false;
  return true;
}

/// Подходит ли вакансия конкретному возрасту (14–18):
/// `minAge <= age <= maxAge`; отсутствующая граница считается открытой.
bool matchesAge(Vacancy vacancy, int age) {
  if (!isTeenSuitable(vacancy)) return false;
  final min = vacancy.minAge;
  final max = vacancy.maxAge;
  if (min != null && age < min) return false;
  if (max != null && age > max) return false;
  return true;
}

/// Ключи регионов карты Беларуси в порядке списка на сайте.
const List<String> kBelarusRegionKeys = <String>[
  'brest',
  'vitebsk',
  'gomel',
  'grodno',
  'minsk-region',
  'minsk-city',
  'mogilev',
];

String normalizePlace(String value) => value
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replaceAll(RegExp(r"[’'`]"), '')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

const Map<String, List<String>> _regionCityStems = <String, List<String>>{
  'brest': <String>[
    'баранович', 'белоозерск', 'берез', 'брест', 'ганцев', 'городищ', 'давид-город', 'дрогичин',
    'жабинк', 'иванов', 'ивацев', 'каменец', 'кобрин', 'коссов', 'лунинец', 'ляхович', 'малорит',
    'микашевич', 'пинск', 'пружан', 'столин', 'телехан',
  ],
  'vitebsk': <String>[
    'бешенкович', 'браслав', 'верхнедвинск', 'витебск', 'глубок', 'городок', 'докшиц', 'дубровн',
    'лепел', 'лиозн', 'миор', 'новолукомл', 'новополоцк', 'оболь', 'орш', 'освея', 'полоцк', 'постав',
    'россон', 'сенн', 'толочин', 'ушач', 'чашник', 'шумилин',
  ],
  'gomel': <String>[
    'брагин', 'буд-кошелев', 'василевич', 'ветк', 'гомел', 'добруш', 'ельск', 'жлобин', 'калинкович',
    'корм', 'лельчиц', 'лоев', 'мозыр', 'наровл', 'октябрьск', 'петриков', 'речиц', 'рогачев',
    'светлогорск', 'стрешин', 'хойник', 'чечерск',
  ],
  'grodno': <String>[
    'берестовиц', 'волковыс', 'воронов', 'гродн', 'дятлов', 'ивье', 'зельв', 'корелич', 'лид', 'мост',
    'новогруд', 'островец', 'ошмян', 'порозов', 'свислоч', 'скидель', 'слоним', 'сморгон', 'щучин',
  ],
  'minsk-region': <String>[
    'березин', 'борисов', 'боровлян', 'вилейк', 'воложин', 'дзержинск', 'жданович', 'жодин', 'заславл',
    'клецк', 'копыл', 'крупк', 'логойск', 'любан', 'марьин', 'мачулищ', 'молодечн', 'мядел', 'несвиж',
    'пухович', 'радошкович', 'ратомк', 'рудзенск', 'слуцк', 'смолевич', 'солигорск', 'старые дороги',
    'столбц', 'узд', 'фанопол', 'червен',
  ],
  'mogilev': <String>[
    'белынич', 'бобруйск', 'быхов', 'глуск', 'горк', 'дрибин', 'кировск', 'кличев', 'климович',
    'костюкович', 'краснополь', 'кричев', 'кругл', 'могилев', 'мстислав', 'осипович', 'славгород',
    'хотимск', 'чаус', 'чериков', 'шклов',
  ],
};

/// Регион по городу или адресу в описании: «Минск» — отдельный город,
/// «Минский район» — Минская область. Неизвестная локация возвращает пустую строку.
String regionForPlace({String city = '', String description = '', String short = ''}) {
  final normalizedCity = normalizePlace(city);
  if (normalizedCity == 'минск' ||
      normalizedCity == 'г. минск' ||
      normalizedCity == 'город минск' ||
      normalizedCity == 'minsk') {
    return 'minsk-city';
  }
  for (final entry in _regionCityStems.entries) {
    if (entry.value.any((stem) => normalizedCity.contains(stem))) return entry.key;
  }
  if (normalizedCity.contains('минск')) return 'minsk-region';
  final address = normalizePlace(<String>[description, short].where((part) => part.isNotEmpty).join(' '));
  if (RegExp(r'(?:^|\s)г\.?\s*минск(?:\s|,|$)|город\s+минск').hasMatch(address)) return 'minsk-city';
  if (RegExp(r'обл\.?\s*брестск|брестская\s+область').hasMatch(address)) return 'brest';
  if (RegExp(r'обл\.?\s*витебск|витебская\s+область').hasMatch(address)) return 'vitebsk';
  if (RegExp(r'обл\.?\s*гомельск|гомельская\s+область').hasMatch(address)) return 'gomel';
  if (RegExp(r'обл\.?\s*гродненск|гродненская\s+область').hasMatch(address)) return 'grodno';
  if (RegExp(r'обл\.?\s*могилевск|могилевская\s+область').hasMatch(address)) return 'mogilev';
  if (RegExp(r'обл\.?\s*минск|минская\s+область').hasMatch(address)) return 'minsk-region';
  return '';
}

String regionForVacancy(Vacancy vacancy) => regionForPlace(
      city: vacancy.city,
      description: vacancy.description,
      short: vacancy.short,
    );

/// Фильтр каталога — повторяет поведение сайта, но показывает только вакансии для 14–18 лет:
/// город, направление, регион, поиск по тексту и возраст (подходит, если minAge <= age <= maxAge;
/// без выбранного возраста — все предложения, подходящие подросткам).
List<Vacancy> filterVacancies(
  List<Vacancy> all, {
  String query = '',
  int? age,
  String city = '',
  String category = '',
  String region = '',
  DateTime? now,
}) {
  final q = query.trim().toLowerCase();
  return all.where((vacancy) {
    if (effectiveStatus(vacancy, now: now) != 'open') return false;
    if (!isTeenSuitable(vacancy)) return false;
    if (city.isNotEmpty && vacancy.city != city) return false;
    if (category.isNotEmpty && vacancy.category != category) return false;
    if (region.isNotEmpty && regionForVacancy(vacancy) != region) return false;
    if (age != null && !matchesAge(vacancy, age)) return false;
    if (q.isNotEmpty) {
      final haystack = [
        vacancy.title,
        vacancy.employer,
        vacancy.short,
        vacancy.description,
        vacancy.city,
        vacancy.category,
      ].join(' ').toLowerCase();
      if (!haystack.contains(q)) return false;
    }
    return true;
  }).toList(growable: false);
}

List<String> uniqueCities(Iterable<Vacancy> vacancies) {
  final values = vacancies.map((v) => v.city).where((c) => c.isNotEmpty).toSet().toList()..sort();
  return values;
}

List<String> uniqueCategories(Iterable<Vacancy> vacancies) {
  final values = vacancies.map((v) => v.category).where((c) => c.isNotEmpty).toSet().toList()..sort();
  return values;
}

/// Русское склонение: plural(2, ['отклик', 'отклика', 'откликов']) → «отклика».
String plural(int n, List<String> forms) {
  final abs = n.abs();
  final x = abs % 100;
  final y = x % 10;
  final index = (x > 10 && x < 20)
      ? 2
      : (y > 1 && y < 5)
          ? 1
          : (y == 1)
              ? 0
              : 2;
  return forms[index];
}

String pluralVacancies(int n) => '$n ${plural(n, const ['предложение', 'предложения', 'предложений'])}';
String pluralApplications(int n) => '$n ${plural(n, const ['отклик', 'отклика', 'откликов'])}';
String pluralVolunteers(int n) => '$n ${plural(n, const ['волонтёр', 'волонтёра', 'волонтёров'])}';
String pluralProfiles(int n) => '$n ${plural(n, const ['направление', 'направления', 'направлений'])}';

String placesLabel(String places) {
  final n = int.tryParse(places.trim());
  if (n == null) return places.trim().isEmpty ? 'Места уточняются' : '$places мест';
  return '$n ${plural(n, const ['место', 'места', 'мест'])}';
}

String formatRuDate(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(date.day)}.${two(date.month)}.${date.year}';
}

String formatTime(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(date.hour)}:${two(date.minute)}';
}

/// Дата из ISO-строки в формате ДД.ММ.ГГГГ (пустая строка, если дата не разобрана).
String formatIsoDate(String? value) {
  if (value == null || value.isEmpty) return '';
  final parsed = DateTime.tryParse(value);
  return parsed == null ? '' : formatRuDate(parsed.toLocal());
}

/// Безопасная ссылка: только http/https.
String safeHttpUrl(String? value) {
  final raw = (value ?? '').trim();
  if (!RegExp(r'^https?://', caseSensitive: false).hasMatch(raw)) return '';
  final uri = Uri.tryParse(raw);
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) return '';
  return raw;
}

String? telUri(String phone) {
  final digits = phone.replaceAll(RegExp(r'[^0-9]'), '');
  return digits.isEmpty ? null : 'tel:+$digits';
}

bool isValidGszUrl(String value) {
  final uri = Uri.tryParse(value.trim());
  return uri != null && uri.scheme == 'https' && uri.host.toLowerCase() == 'gsz.gov.by';
}

/// Достаёт JSON из файла вида `window.VACANCY_FEED = { ... };` (data/vacancies.js).
Map<String, dynamic> parseVacancyFeedScript(String source) {
  final start = source.indexOf('{');
  final end = source.lastIndexOf('}');
  if (start < 0 || end <= start) throw const FormatException('В ответе нет данных ленты вакансий');
  final decoded = jsonDecode(source.substring(start, end + 1));
  if (decoded is! Map) throw const FormatException('Неожиданный формат ленты вакансий');
  return decoded.map((key, value) => MapEntry(key.toString(), value));
}

enum NewsKind { site, news }

class NewsFeedEntry {
  const NewsFeedEntry({
    required this.id,
    required this.kind,
    required this.title,
    required this.summary,
    required this.sourceName,
    required this.dateLabel,
    this.url,
    this.route,
  });

  final String id;
  final NewsKind kind;
  final String title;
  final String summary;
  final String sourceName;
  final String dateLabel;
  final String? url;

  /// Внутренний маршрут сайта: campaigns, activity или news.
  final String? route;
}

/// Подборка «В фокусе»: актуальный набор, новости из открытых источников и фото галереи.
List<NewsFeedEntry> buildNewsFeed({
  required List<NewsItem> news,
  required List<VolunteerCampaign> campaigns,
  required List<GalleryItem> gallery,
}) {
  final entries = <NewsFeedEntry>[];
  for (final campaign in campaigns.take(1)) {
    entries.add(NewsFeedEntry(
      id: 'campaign-${campaign.id}',
      kind: NewsKind.site,
      title: campaign.title,
      summary: [campaign.organization, campaign.city].where((part) => part.isNotEmpty).join(' · '),
      sourceName: 'ПРОСТАРТ · Актуальный набор',
      dateLabel: '',
      route: 'campaigns',
    ));
  }
  for (var i = 0; i < news.length && i < 3; i++) {
    final item = news[i];
    final url = safeHttpUrl(item.url);
    if (url.isEmpty) continue;
    entries.add(NewsFeedEntry(
      id: item.id.isNotEmpty ? item.id : 'news-$i',
      kind: NewsKind.news,
      title: item.title,
      summary: item.summary,
      sourceName: item.sourceName,
      dateLabel: item.dateLabel,
      url: url,
    ));
  }
  for (final photo in gallery.take(2)) {
    entries.add(NewsFeedEntry(
      id: 'gallery-${photo.id}',
      kind: NewsKind.site,
      title: photo.name,
      summary: [photo.school, photo.city].where((part) => part.isNotEmpty).join(' · '),
      sourceName: 'ПРОСТАРТ · Фотогалерея',
      dateLabel: '',
      route: 'activity',
    ));
  }
  return entries.take(6).toList(growable: false);
}

class ApplicationStatus {
  const ApplicationStatus(this.label, this.tone);

  final String label;

  /// open — актуально, closed — набор завершён/объявление неактуально, removed — снято с публикации.
  final String tone;
}

ApplicationStatus applicationStatus(
  ApplicationItem item, {
  required List<Vacancy> vacancies,
  required List<DetachmentVacancy> detachments,
  DateTime? now,
}) {
  if (detachments.any((v) => v.id == item.id)) {
    return const ApplicationStatus('Перечень студотрядов 2026', 'open');
  }
  Vacancy? vacancy;
  for (final v in vacancies) {
    if (v.id == item.id) {
      vacancy = v;
      break;
    }
  }
  if (vacancy == null) return const ApplicationStatus('Вакансия снята с публикации', 'removed');
  final status = effectiveStatus(vacancy, now: now);
  if (status == 'filled') return const ApplicationStatus('Набор завершён', 'closed');
  if (status == 'open') return const ApplicationStatus('Актуально', 'open');
  return const ApplicationStatus('Объявление неактуально', 'closed');
}
