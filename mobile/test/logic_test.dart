import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:prostart_mobile/logic.dart';
import 'package:prostart_mobile/models.dart';

import 'fake_api.dart';

void main() {
  final now = DateTime.utc(2026, 12, 17, 12);

  group('effectiveStatus', () {
    test('открытая вакансия без даты — open', () {
      expect(effectiveStatus(makeVacancy(), now: now), 'open');
    });

    test('заполненный статус важнее даты', () {
      expect(
        effectiveStatus(
          makeVacancy(status: 'filled', validUntil: '2027-01-01'),
          now: now,
        ),
        'filled',
      );
      expect(
        effectiveStatus(makeVacancy(status: 'archived'), now: now),
        'archived',
      );
    });

    test('истёкшая дата актуальности скрывает вакансию', () {
      expect(
        effectiveStatus(makeVacancy(validUntil: '2026-12-01'), now: now),
        'expired',
      );
      expect(
        effectiveStatus(makeVacancy(validUntil: '2027-01-01'), now: now),
        'open',
      );
      expect(
        effectiveStatus(makeVacancy(validUntil: 'не дата'), now: now),
        'open',
      );
    });
  });

  group('filterVacancies', () {
    final all = <Vacancy>[
      makeVacancy(
        id: 'a',
        title: 'Курьер',
        city: 'Минск',
        category: 'Сервис',
        minAge: 14,
        short: 'Доставка документов',
      ),
      makeVacancy(
        id: 'b',
        title: 'Помощник в цехе',
        city: 'Могилев',
        category: 'Производство',
        minAge: 16,
        short: 'Сборка и упаковка',
      ),
      makeVacancy(
        id: 'c',
        title: 'Вожатый',
        city: 'Минск',
        category: 'Образование',
        minAge: 18,
        short: 'Летний лагерь',
      ),
      makeVacancy(
        id: 'd',
        title: 'Просроченная',
        city: 'Минск',
        category: 'Сервис',
        validUntil: '2026-01-01',
      ),
      makeVacancy(
        id: 'e',
        title: 'Закрытая',
        city: 'Минск',
        category: 'Сервис',
        status: 'filled',
      ),
      makeVacancy(
        id: 'f',
        title: 'Без возраста',
        city: 'Гомель',
        category: 'Торговля',
        minAge: null,
        maxAge: null,
      ),
      makeVacancy(
        id: 'g',
        city: 'Могилев',
        category: 'Сервис',
        minAge: 16,
        maxAge: 18,
      ),
      makeVacancy(
        id: 'h',
        city: 'Гомель',
        category: 'Торговля',
        minAge: 14,
        maxAge: 16,
      ),
      makeVacancy(
        id: 'i',
        city: 'Гомель',
        category: 'Торговля',
        minAge: 16,
        maxAge: null,
      ),
      makeVacancy(
        id: 'j',
        city: 'Брест',
        category: 'Сервис',
        minAge: 19,
        maxAge: null,
      ),
      makeVacancy(
        id: 'k',
        city: 'Витебск',
        category: 'Торговля',
        minAge: 12,
        maxAge: 13,
      ),
      makeVacancy(
        id: 'l',
        city: 'Гродно',
        category: 'Сервис',
        minAge: 14,
        maxAge: null,
      ),
    ];

    List<String> ids(List<Vacancy> list) => list.map((v) => v.id).toList();

    test('без фильтров оставляет только открытые и подходящие подросткам 14–18 лет', () {
      // c («с 18 лет») подходит 18-летним; j («с 19 лет») и k («до 13 лет») отсеиваются.
      expect(ids(filterVacancies(all, now: now)), <String>[
        'a',
        'b',
        'c',
        'f',
        'g',
        'h',
        'i',
        'l',
      ]);
      expect(isTeenSuitable(all.firstWhere((v) => v.id == 'a')), isTrue);
      expect(isTeenSuitable(all.firstWhere((v) => v.id == 'j')), isFalse);
      expect(isTeenSuitable(all.firstWhere((v) => v.id == 'k')), isFalse);
    });

    test('фильтр по городу и направлению — точное совпадение', () {
      expect(ids(filterVacancies(all, city: 'Минск', now: now)), <String>[
        'a',
        'c',
      ]);
      expect(ids(filterVacancies(all, city: 'Мин', now: now)), isEmpty);
      expect(
        ids(filterVacancies(all, category: 'Производство', now: now)),
        <String>['b'],
      );
    });

    test(
      'поиск без учёта регистра по названию, организации, описанию и городу',
      () {
        expect(
          ids(filterVacancies(all, query: '  КУРЬЕР ', now: now)),
          <String>['a'],
        );
        expect(ids(filterVacancies(all, query: 'упаковка', now: now)), <String>[
          'b',
        ]);
        expect(
          ids(filterVacancies(all, query: 'библиотека', now: now)),
          <String>['a', 'b', 'c', 'f', 'g', 'h', 'i', 'l'],
        );
        expect(ids(filterVacancies(all, query: 'Гомель', now: now)), <String>[
          'f',
          'h',
          'i',
        ]);
        expect(
          filterVacancies(all, query: 'несуществующее', now: now),
          isEmpty,
        );
      },
    );

    test('возраст: minAge <= age <= maxAge; без границ — подходит всем; maxAge не игнорируется', () {
      expect(ids(filterVacancies(all, age: 14, now: now)), <String>[
        'a',
        'f',
        'h',
        'l',
      ]);
      expect(ids(filterVacancies(all, age: 16, now: now)), <String>[
        'a',
        'b',
        'f',
        'g',
        'h',
        'i',
        'l',
      ]);
      // h («с 14 до 16 лет») уже не подходит 17-летним, g («с 16 до 18 лет») — подходит.
      expect(ids(filterVacancies(all, age: 17, now: now)), <String>[
        'a',
        'b',
        'f',
        'g',
        'i',
        'l',
      ]);
      // i и l с maxAge == null («с 16 лет» / «с 14 лет») не отсекаются для 18 лет.
      expect(ids(filterVacancies(all, age: 18, now: now)), <String>[
        'a',
        'b',
        'c',
        'f',
        'g',
        'i',
        'l',
      ]);
    });

    test('фильтры комбинируются', () {
      expect(
        ids(
          filterVacancies(
            all,
            query: 'м',
            age: 16,
            city: 'Могилев',
            category: 'Производство',
            now: now,
          ),
        ),
        <String>['b'],
      );
      expect(
        filterVacancies(all, age: 14, category: 'Производство', now: now),
        isEmpty,
      );
    });
  });

  group('регионы Беларуси', () {
    test('regionForPlace определяет область, Минск и Минскую область по городу или адресу', () {
      expect(regionForPlace(city: 'Минск'), 'minsk-city');
      expect(regionForPlace(city: 'Минский район'), 'minsk-region');
      expect(regionForPlace(city: 'Барановичи'), 'brest');
      expect(regionForPlace(city: 'Лепельский район'), 'vitebsk');
      expect(regionForPlace(city: 'Молодечненский район'), 'minsk-region');
      expect(regionForPlace(city: 'Гомель'), 'gomel');
      expect(regionForPlace(city: 'Гродно'), 'grodno');
      expect(regionForPlace(city: 'Могилев'), 'mogilev');
      expect(
        regionForPlace(
          city: 'Неизвестный город',
          description: 'Адрес: обл. Витебская, г. Полоцк',
        ),
        'vitebsk',
      );
      expect(
        regionForPlace(
          city: 'Беларусь',
          description: 'Адрес: г. Минск, ул. Пример',
        ),
        'minsk-city',
      );
      expect(regionForPlace(city: 'Беларусь'), '');
    });

    test('filterVacancies фильтрует по региону', () {
      final list = <Vacancy>[
        makeVacancy(id: 'minsk', city: 'Минск'),
        makeVacancy(id: 'minsk-region', city: 'Жодино'),
        makeVacancy(id: 'brest', city: 'Барановичи'),
        makeVacancy(id: 'gomel', city: 'Гомель'),
      ];
      List<String> ids(List<Vacancy> items) => items.map((v) => v.id).toList();
      expect(
        ids(filterVacancies(list, region: 'minsk-city', now: now)),
        <String>['minsk'],
      );
      expect(
        ids(filterVacancies(list, region: 'minsk-region', now: now)),
        <String>['minsk-region'],
      );
      expect(ids(filterVacancies(list, region: 'brest', now: now)), <String>[
        'brest',
      ]);
      expect(ids(filterVacancies(list, region: 'gomel', now: now)), <String>[
        'gomel',
      ]);
    });
  });

  group('mergeVacancies', () {
    test(
      'объединяет ленту и одобренные вакансии без дублей, лента в приоритете',
      () {
        final feed = <Vacancy>[
          makeVacancy(id: '1', title: 'Из ленты'),
          makeVacancy(id: '2'),
        ];
        final approved = <Vacancy>[
          makeVacancy(id: '2', title: 'Дубль'),
          makeVacancy(id: 'sub-1', title: 'От организации'),
          makeVacancy(id: ''),
        ];
        final merged = mergeVacancies(feed, approved);
        expect(merged.map((v) => v.id).toList(), <String>['1', '2', 'sub-1']);
        expect(merged.first.title, 'Из ленты');
        expect(merged[1].title, 'Помощник библиотекаря');
      },
    );

    test('пустые списки дают пустой результат', () {
      expect(mergeVacancies(const <Vacancy>[], const <Vacancy>[]), isEmpty);
    });
  });

  group('uniqueCities / uniqueCategories', () {
    test('сортируют уникальные непустые значения', () {
      final list = <Vacancy>[
        makeVacancy(id: '1', city: 'Минск', category: 'Сервис'),
        makeVacancy(id: '2', city: 'Гомель', category: 'Торговля'),
        makeVacancy(id: '3', city: 'Минск', category: 'Сервис'),
        makeVacancy(id: '4', city: '', category: ''),
      ];
      expect(uniqueCities(list), <String>['Гомель', 'Минск']);
      expect(uniqueCategories(list), <String>['Сервис', 'Торговля']);
    });
  });

  group('склонения и подписи', () {
    test('plural выбирает форму по русским правилам', () {
      final forms = <String>['отклик', 'отклика', 'откликов'];
      expect(plural(1, forms), 'отклик');
      expect(plural(2, forms), 'отклика');
      expect(plural(4, forms), 'отклика');
      expect(plural(5, forms), 'откликов');
      expect(plural(11, forms), 'откликов');
      expect(plural(12, forms), 'откликов');
      expect(plural(21, forms), 'отклик');
      expect(plural(22, forms), 'отклика');
      expect(plural(0, forms), 'откликов');
      expect(plural(112, forms), 'откликов');
    });

    test('готовые подписи', () {
      expect(pluralVacancies(1), '1 предложение');
      expect(pluralVacancies(2), '2 предложения');
      expect(pluralVacancies(34), '34 предложения');
      expect(pluralApplications(0), '0 откликов');
      expect(pluralApplications(21), '21 отклик');
      expect(pluralVolunteers(2), '2 волонтёра');
      expect(pluralProfiles(7), '7 направлений');
      expect(placesLabel('1860'), '1860 мест');
      expect(placesLabel('2'), '2 места');
      expect(placesLabel('1'), '1 место');
      expect(placesLabel(''), 'Места уточняются');
      expect(placesLabel('несколько'), 'несколько мест');
    });

    test('даты', () {
      expect(formatIsoDate('2026-12-07'), '07.12.2026');
      expect(formatIsoDate(''), '');
      expect(formatIsoDate(null), '');
      expect(formatIsoDate('не дата'), '');
      expect(formatRuDate(DateTime(2026, 3, 5)), '05.03.2026');
      expect(formatTime(DateTime(2026, 3, 5, 9, 7)), '09:07');
    });
  });

  group('ссылки', () {
    test('safeHttpUrl пропускает только http/https', () {
      expect(safeHttpUrl('https://gsz.gov.by/x'), 'https://gsz.gov.by/x');
      expect(
        safeHttpUrl(' http://example.com/a?b=1 '),
        'http://example.com/a?b=1',
      );
      expect(safeHttpUrl('javascript:alert(1)'), '');
      expect(safeHttpUrl('ftp://example.com'), '');
      expect(safeHttpUrl('gsz.gov.by'), '');
      expect(safeHttpUrl(null), '');
    });

    test('telUri собирает номер только из цифр', () {
      expect(telUri('+375 (23) 256-85-71'), 'tel:+375232568571');
      expect(telUri('нет номера'), isNull);
    });

    test('ссылка отклика через Telegram-бота', () {
      expect(
        vacancyBotStartUrl('job-123'),
        'https://t.me/prostartbrsmbot?start=v_job-123',
      );
      expect(
        vacancyBotStartUrl('sub-1', botUsername: 'custom_bot'),
        'https://t.me/custom_bot?start=v_sub-1',
      );
      expect(
        vacancyBotStartUrl('abc', botUsername: 'bad name!'),
        'https://t.me/prostartbrsmbot?start=v_abc',
      );
      expect(vacancyBotStartUrl(''), isNull);
      expect(vacancyBotStartUrl('id with spaces'), isNull);
      expect(vacancyBotStartUrl('a' * 47), isNull);
    });

    test('isValidGszUrl требует https и домен gsz.gov.by', () {
      expect(
        isValidGszUrl('https://gsz.gov.by/registration/vacancy-search/'),
        isTrue,
      );
      expect(isValidGszUrl('https://GSZ.GOV.BY/x'), isTrue);
      expect(isValidGszUrl('http://gsz.gov.by/x'), isFalse);
      expect(isValidGszUrl('https://gsz.gov.by.evil.example/x'), isFalse);
      expect(isValidGszUrl('https://example.com/?gsz.gov.by'), isFalse);
      expect(isValidGszUrl(''), isFalse);
    });
  });

  group('parseVacancyFeedScript', () {
    test('достаёт JSON из обёртки window.VACANCY_FEED = {...};', () {
      const source =
          'window.VACANCY_FEED = {"generatedAt":"2026-12-17T10:00:00Z","items":[{"id":"1","title":"Тест"}]};\n';
      final parsed = parseVacancyFeedScript(source);
      final feed = VacancyFeed.fromJson(parsed);
      expect(feed.generatedAt, '2026-12-17T10:00:00Z');
      expect(feed.items.single.id, '1');
      expect(feed.items.single.title, 'Тест');
    });

    test('некорректный ответ — FormatException', () {
      expect(
        () => parseVacancyFeedScript('<html>ошибка</html>'),
        throwsFormatException,
      );
      expect(
        () => parseVacancyFeedScript('window.VACANCY_FEED = [];'),
        throwsFormatException,
      );
      expect(() => parseVacancyFeedScript('{'), throwsFormatException);
    });
  });

  group('модели', () {
    test('Vacancy.fromJson подставляет значения по умолчанию', () {
      final vacancy = Vacancy.fromJson(<String, dynamic>{
        'id': 'x',
        'title': 'T',
        'minAge': '16',
      });
      expect(vacancy.status, 'open');
      expect(vacancy.tag, 'Вакансия');
      expect(vacancy.category, 'Вакансия');
      expect(vacancy.minAge, 16);
      expect(vacancy.displayPay, 'Оплата по условиям работодателя');
      expect(vacancy.displaySchedule, 'График уточняется');
      expect(vacancy.displayAge, 'Уточняется у работодателя');
      expect(vacancy.displayShort, '');
      expect(vacancy.requirements, isEmpty);
    });

    test('Vacancy toJson/fromJson сохраняет поля', () {
      final original = makeVacancy(
        id: '7',
        city: 'Гомель',
        validUntil: '2026-12-31',
        sourceUrl: 'https://rabota.by/vacancy/1',
        minAge: 16,
        maxAge: 18,
        external: true,
      );
      final restored = Vacancy.fromJson(
        jsonDecode(jsonEncode(original.toJson())) as Map<String, dynamic>,
      );
      expect(restored.id, original.id);
      expect(restored.title, original.title);
      expect(restored.city, original.city);
      expect(restored.requirements, original.requirements);
      expect(restored.validUntil, original.validUntil);
      expect(restored.minAge, original.minAge);
      expect(restored.maxAge, original.maxAge);
      expect(restored.gszUrl, original.gszUrl);
      expect(restored.external, isTrue);
      expect(restored.teenFriendly, isTrue);
    });

    test('ApplicationItem toJson/fromJson', () {
      const item = ApplicationItem(
        id: 'v1',
        title: 'Курьер',
        employer: 'ООО',
        city: 'Минск',
        date: '17.12.2026',
      );
      final restored = ApplicationItem.fromJson(
        jsonDecode(jsonEncode(item.toJson())) as Map<String, dynamic>,
      );
      expect(restored.id, 'v1');
      expect(restored.title, 'Курьер');
      expect(restored.employer, 'ООО');
      expect(restored.city, 'Минск');
      expect(restored.date, '17.12.2026');
    });

    test('AiAnswer: source=manual означает проверку модератором', () {
      expect(const AiAnswer(text: 'x', source: 'manual').isManual, isTrue);
      expect(const AiAnswer(text: 'x', source: 'ai').isManual, isFalse);
    });
  });

  group('лента «В фокусе»', () {
    final campaigns = <VolunteerCampaign>[
      const VolunteerCampaign(
        id: 'c1',
        title: 'Набор волонтёров',
        organization: 'Красный Крест',
        city: 'Гомель',
        description: '',
        benefits: <String>[],
        phone: '',
        source: '',
        image: '',
      ),
      const VolunteerCampaign(
        id: 'c2',
        title: 'Второй набор',
        organization: 'Организация',
        city: 'Минск',
        description: '',
        benefits: <String>[],
        phone: '',
        source: '',
        image: '',
      ),
    ];
    final news = <NewsItem>[
      const NewsItem(
        id: 'n1',
        title: 'Новость 1',
        summary: 's',
        publishedAt: '',
        dateLabel: '1 декабря',
        sourceName: 'БелТА',
        url: 'https://belta.by/1',
      ),
      const NewsItem(
        id: 'n2',
        title: 'Плохая ссылка',
        summary: 's',
        publishedAt: '',
        dateLabel: '',
        sourceName: '—',
        url: 'javascript:alert(1)',
      ),
      const NewsItem(
        id: 'n3',
        title: 'Новость 3',
        summary: 's',
        publishedAt: '',
        dateLabel: '3 декабря',
        sourceName: 'БелТА',
        url: 'https://belta.by/3',
      ),
    ];
    final gallery = <GalleryItem>[
      const GalleryItem(
        id: 'g1',
        kind: 'Отряд',
        name: 'Звезда',
        school: 'ГГМК',
        city: 'Гомель',
        image: 'assets/squads/zvezda.webp',
        source: '',
      ),
      const GalleryItem(
        id: 'g2',
        kind: 'Отряд',
        name: 'Машинка',
        school: 'ГГМК',
        city: 'Гомель',
        image: 'assets/squads/mashinka.webp',
        source: '',
      ),
      const GalleryItem(
        id: 'g3',
        kind: 'Отряд',
        name: 'Лишнее',
        school: '',
        city: '',
        image: '',
        source: '',
      ),
    ];

    test('собирает кампанию, валидные новости и фото, ограничивает шестью', () {
      final entries = buildNewsFeed(
        news: news,
        campaigns: campaigns,
        gallery: gallery,
      );
      expect(entries.map((e) => e.id).toList(), <String>[
        'campaign-c1',
        'n1',
        'n3',
        'gallery-g1',
        'gallery-g2',
      ]);
      expect(entries.first.kind, NewsKind.site);
      expect(entries.first.route, 'campaigns');
      expect(entries.first.summary, 'Красный Крест · Гомель');
      expect(entries[1].kind, NewsKind.news);
      expect(entries[1].url, 'https://belta.by/1');
      expect(entries.last.route, 'activity');
      expect(entries.last.sourceName, 'ПРОСТАРТ · Фотогалерея');
    });

    test('пустые данные — пустая лента', () {
      final entries = buildNewsFeed(
        news: const <NewsItem>[],
        campaigns: const <VolunteerCampaign>[],
        gallery: const <GalleryItem>[],
      );
      expect(entries, isEmpty);
    });
  });

  group('applicationStatus («Мои отклики»)', () {
    final vacancies = <Vacancy>[
      makeVacancy(id: 'open-1'),
      makeVacancy(id: 'filled-1', status: 'filled'),
      makeVacancy(id: 'expired-1', validUntil: '2026-01-01'),
    ];
    final detachments = <DetachmentVacancy>[
      makeDetachment(id: 'det-1', profile: 'build'),
    ];

    test('вакансия из перечня студотрядов', () {
      final status = applicationStatus(
        makeApplication('det-1'),
        vacancies: vacancies,
        detachments: detachments,
        now: now,
      );
      expect(status.label, 'Перечень студотрядов 2026');
      expect(status.tone, 'open');
    });

    test('снятая с публикации вакансия', () {
      final status = applicationStatus(
        makeApplication('missing'),
        vacancies: vacancies,
        detachments: detachments,
        now: now,
      );
      expect(status.label, 'Вакансия снята с публикации');
      expect(status.tone, 'removed');
    });

    test('набор завершён', () {
      final status = applicationStatus(
        makeApplication('filled-1'),
        vacancies: vacancies,
        detachments: detachments,
        now: now,
      );
      expect(status.label, 'Набор завершён');
      expect(status.tone, 'closed');
    });

    test('актуальная и неактуальная вакансии', () {
      final open = applicationStatus(
        makeApplication('open-1'),
        vacancies: vacancies,
        detachments: detachments,
        now: now,
      );
      expect(open.label, 'Актуально');
      expect(open.tone, 'open');
      final expired = applicationStatus(
        makeApplication('expired-1'),
        vacancies: vacancies,
        detachments: detachments,
        now: now,
      );
      expect(expired.label, 'Объявление неактуально');
      expect(expired.tone, 'closed');
    });
  });

  group('встроенные офлайн-данные', () {
    Map<String, dynamic> readJson(String name) =>
        jsonDecode(File('assets/data/$name').readAsStringSync())
            as Map<String, dynamic>;

    test('vacancies.json — лента с реальными вакансиями ГСЗ', () {
      final feed = VacancyFeed.fromJson(readJson('vacancies.json'));
      expect(feed.generatedAt, isNotEmpty);
      expect(feed.items.length, greaterThanOrEqualTo(30));
      for (final vacancy in feed.items) {
        expect(vacancy.id, isNotEmpty);
        expect(vacancy.title, isNotEmpty);
        expect(vacancy.employer, isNotEmpty);
        expect(vacancy.city, isNotEmpty);
        expect(vacancy.category, isNotEmpty);
        expect(vacancy.ageLabel, isNotEmpty);
        expect(
          regionForVacancy(vacancy),
          isNotEmpty,
          reason:
              'У вакансии ${vacancy.id} (${vacancy.city}) должен определяться регион',
        );
        expect(
          isValidGszUrl(vacancy.gszUrl),
          isTrue,
          reason: 'Вакансия ${vacancy.id} должна ссылаться на gsz.gov.by',
        );
        expect(effectiveStatus(vacancy, now: DateTime.utc(2025, 1, 1)), 'open');
      }
      expect(
        feed.items.map((v) => v.city).toSet().length,
        greaterThanOrEqualTo(10),
      );
      expect(
        feed.items.map((v) => v.category).toSet().length,
        greaterThanOrEqualTo(5),
      );

      // В каталог попадают только вакансии, подходящие подросткам 14–18 лет.
      for (final vacancy in feed.items) {
        expect(
          isTeenSuitable(vacancy),
          isTrue,
          reason: 'Вакансия ${vacancy.id} (${vacancy.title}) не для 14–18 лет',
        );
      }
      final for14 = filterVacancies(
        feed.items,
        age: 14,
        now: DateTime.utc(2026, 1, 1),
      );
      final for16 = filterVacancies(
        feed.items,
        age: 16,
        now: DateTime.utc(2026, 1, 1),
      );
      final for18 = filterVacancies(
        feed.items,
        age: 18,
        now: DateTime.utc(2026, 1, 1),
      );
      expect(for14, isNotEmpty);
      expect(for16.length, greaterThanOrEqualTo(for14.length));
      expect(for18.length, greaterThanOrEqualTo(for14.length));
      for (final vacancy in for18) {
        expect(vacancy.minAge == null || vacancy.minAge! <= 18, isTrue);
        expect(vacancy.maxAge == null || vacancy.maxAge! >= 18, isTrue);
      }
      // Вакансии «с N лет» (maxAge == null) не должны отсекаться возрастным фильтром.
      expect(for18.any((v) => v.maxAge == null), isTrue);
    });

    test('detachment_vacancies.json — перечень вакансий студотрядов', () {
      final raw = jsonDecode(
        File('assets/data/detachment_vacancies.json').readAsStringSync(),
      ) as List<dynamic>;
      final items = raw
          .map((item) => DetachmentVacancy.fromJson(asMap(item)))
          .toList();
      expect(items.length, greaterThanOrEqualTo(80));
      for (final item in items) {
        expect(item.id, isNotEmpty);
        expect(item.work, isNotEmpty);
        expect(item.organization, isNotEmpty);
        expect(item.profile, isNotEmpty);
      }
      final fallback = readJson('site_fallback.json');
      final profileIds = asMapList(fallback['profiles'])
          .map((p) => asString(p['id']))
          .toSet();
      expect(profileIds.length, 7);
      expect(items.every((item) => profileIds.contains(item.profile)), isTrue);
    });

    test('site_fallback.json — разделы сайта для офлайна', () {
      final fallback = readJson('site_fallback.json');
      final content = StaticContent.fromJson(fallback);
      expect(content.gallery.length, greaterThanOrEqualTo(6));
      expect(content.volunteers.length, greaterThanOrEqualTo(2));
      expect(content.campaigns.length, greaterThanOrEqualTo(1));
      expect(content.documents.length, 3);
      expect(content.news.length, 3);
      expect(content.profiles.length, 7);
      expect(content.rightsTopics.length, 4);
      expect(content.catalogCategories.length, 7);
      expect(
        content.documents.every(
          (d) => d.file.endsWith('.pdf') && d.title.isNotEmpty,
        ),
        isTrue,
      );
      expect(content.news.every((n) => safeHttpUrl(n.url).isNotEmpty), isTrue);
    });
  });
}

ApplicationItem makeApplication(String id) => ApplicationItem(
  id: id,
  title: 'Тестовая вакансия',
  employer: 'Организация',
  city: 'Минск',
  date: '17.12.2026',
);

DetachmentVacancy makeDetachment({
  String id = 'd1',
  String profile = 'build',
}) => DetachmentVacancy(
  id: id,
  sourceNumber: 1,
  organization: 'Организация',
  object: 'Объект',
  period: 'Июль',
  places: '5',
  work: 'Подсобный рабочий',
  profile: profile,
  minimumAge: 'с 14 лет',
  duration: '14 дней',
);
