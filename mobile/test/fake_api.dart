import 'package:prostart_mobile/data/api_service.dart';
import 'package:prostart_mobile/models.dart';

/// Подменный сервер для тестов: не ходит в сеть, записывает вызовы.
class FakeProstartApi implements ProstartApi {
  FakeProstartApi({
    this.publicData,
    this.feedData,
    this.explainAnswer = const AiAnswer(text: 'Коротко: работа подойдёт подростку.', source: 'manual'),
    this.explainError,
    this.submitError,
    this.offline = false,
  });

  /// Если true — запросы к сайту падают с ошибкой сети (проверка офлайн-режима).
  final bool offline;

  Map<String, dynamic>? publicData;
  Map<String, dynamic>? feedData;
  AiAnswer explainAnswer;
  Object? explainError;
  Object? submitError;

  int publicCalls = 0;
  int feedCalls = 0;
  int explainCalls = 0;
  final List<Map<String, String>> submissions = <Map<String, String>>[];
  final List<Map<String, String>> explainRequests = <Map<String, String>>[];

  static const ApiException offlineError = ApiException('Нет связи с сайтом');

  @override
  Future<Map<String, dynamic>> fetchPublic() async {
    publicCalls++;
    if (offline) throw offlineError;
    return publicData ?? <String, dynamic>{};
  }

  @override
  Future<Map<String, dynamic>> fetchVacancyFeed() async {
    feedCalls++;
    if (offline) throw offlineError;
    return feedData ?? <String, dynamic>{'generatedAt': '', 'items': <dynamic>[]};
  }

  @override
  Future<AiAnswer> explain({required String title, String category = ''}) async {
    explainCalls++;
    explainRequests.add(<String, String>{'title': title, 'category': category});
    if (explainError != null) throw explainError!;
    return explainAnswer;
  }

  @override
  Future<void> submitOpportunity(Map<String, String> fields) async {
    if (submitError != null) throw submitError!;
    submissions.add(Map<String, String>.of(fields));
  }
}

/// Конструктор тестовой вакансии со значениями по умолчанию.
Vacancy makeVacancy({
  String id = 'v1',
  String title = 'Помощник библиотекаря',
  String employer = 'Городская библиотека',
  String city = 'Минск',
  String category = 'Образование',
  String pay = 'от 10 руб./час',
  String schedule = '4 часа в день',
  String short = 'Расстановка книг и помощь читателям.',
  String description = 'Работа в читальном зале, помощь с формулярами.',
  List<String> requirements = const <String>['Возраст от 14 лет', 'Медосмотр'],
  String ageLabel = 'с 14 лет',
  String tag = 'Для подростков',
  String sourceName = 'ГСЗ',
  String sourceUrl = '',
  String gszUrl = 'https://gsz.gov.by/registration/vacancy/1',
  String status = 'open',
  String? validUntil,
  String? publishedAt = '2026-12-01',
  int? minAge = 14,
  int? maxAge = 18,
  bool external = true,
}) {
  return Vacancy(
    id: id,
    title: title,
    employer: employer,
    city: city,
    category: category,
    pay: pay,
    schedule: schedule,
    short: short,
    description: description,
    requirements: requirements,
    ageLabel: ageLabel,
    tag: tag,
    sourceId: 'gsz',
    sourceName: sourceName,
    sourceUrl: sourceUrl,
    publishedAt: publishedAt,
    validUntil: validUntil,
    status: status,
    external: external,
    teenFriendly: true,
    gszUrl: gszUrl,
    minAge: minAge,
    maxAge: maxAge,
  );
}
