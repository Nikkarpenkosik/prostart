import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:prostart_mobile/app.dart';
import 'package:prostart_mobile/data/api_service.dart';
import 'package:prostart_mobile/data/app_state.dart';
import 'package:prostart_mobile/logic.dart';
import 'package:prostart_mobile/models.dart';
import 'package:prostart_mobile/screens/job_detail_screen.dart';
import 'package:prostart_mobile/screens/jobs_screen.dart';
import 'package:prostart_mobile/screens/more_screen.dart';
import 'package:prostart_mobile/screens/my_applications_screen.dart';
import 'package:prostart_mobile/screens/submit_screen.dart';
import 'package:prostart_mobile/theme.dart';
import 'package:prostart_mobile/widgets/common.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_api.dart';

/// Загружает состояние с встроенными ассетами и подменным API.
Future<AppState> _loadedState(WidgetTester tester, FakeProstartApi api) async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  final state = AppState(api: api);
  await tester.runAsync(() async {
    await state.init();
    await Future<void>.delayed(const Duration(milliseconds: 40));
  });
  addTearDown(state.dispose);
  return state;
}

Widget _harness(AppState state, Widget home) {
  return AppScope(
    state: state,
    child: AnimatedBuilder(
      animation: state,
      builder: (context, _) => MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light,
        darkTheme: AppTheme.dark,
        themeMode: state.themeMode,
        locale: const Locale('ru', 'RU'),
        supportedLocales: const <Locale>[Locale('ru', 'RU')],
        localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        // Экраны рассчитаны на то, что Material-предок и Scaffold есть выше по дереву (RootShell).
        home: Scaffold(body: home),
      ),
    ),
  );
}

void _phoneSurface(WidgetTester tester, {double height = 932}) {
  tester.view.physicalSize = Size(430, height);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> _scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    140,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'Приложение запускается офлайн: главная, вкладки и встроенные данные',
    (WidgetTester tester) async {
      _phoneSurface(tester);
      final api = FakeProstartApi(offline: true);
      final state = await _loadedState(tester, api);
      await tester.pumpWidget(ProstartApp(state: state));
      await tester.pumpAndSettle();

      // Встроенные данные подхватились, связь с сайтом недоступна — показываем предупреждение и контент.
      expect(state.initializing, isFalse);
      expect(state.vacancies.length, greaterThanOrEqualTo(30));
      expect(state.profiles.length, 7);
      expect(state.detachmentVacancies.length, greaterThanOrEqualTo(80));
      expect(state.syncError, isNotNull);
      expect(find.text('ПРОСТАРТ'), findsWidgets);
      expect(find.text('ТВОЙ СТАРТ В РАБОТЕ'), findsOneWidget);
      expect(find.text('НЕТ СВЯЗИ С САЙТОМ'), findsOneWidget);
      expect(find.byType(NavigationBar), findsOneWidget);

      Finder nav(String label) => find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text(label),
      );

      await tester.tap(nav('Вакансии'));
      await tester.pumpAndSettle();
      expect(
        find.text('Реальные предложения для подростков 14–18 лет'),
        findsOneWidget,
      );

      await tester.tap(nav('Отряды'));
      await tester.pumpAndSettle();
      expect(find.text('Выбирай направление'), findsOneWidget);

      await tester.tap(nav('Волонтёры'));
      await tester.pumpAndSettle();
      expect(find.text('Чем занимаются волонтёры'), findsOneWidget);

      await tester.tap(nav('Ещё'));
      await tester.pumpAndSettle();
      expect(find.text('Преимущества студотряда'), findsOneWidget);
      // Раздел «О приложении» находится в конце длинного списка — прокручиваем к нему.
      await tester.scrollUntilVisible(
        find.text('О приложении'),
        280,
        scrollable: find
            .descendant(
              of: find.byType(MoreScreen),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.pumpAndSettle();
      expect(find.text('О приложении'), findsOneWidget);

      // Останавливаем таймеры карусели и анимаций перед завершением теста.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    },
  );

  testWidgets('Карточка вакансии: сохранение отклика и вопрос к ИИ', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester);
    final api = FakeProstartApi(
      offline: true,
      explainAnswer: const AiAnswer(
        text: 'Коротко: расстановка книг и помощь читателям.',
        source: 'manual',
      ),
    );
    final state = await _loadedState(tester, api);
    final vacancy = state.openVacancies.first;
    await tester.pumpWidget(_harness(state, JobDetailScreen(vacancy: vacancy)));
    await tester.pumpAndSettle();

    expect(find.text(vacancy.title), findsOneWidget);
    expect(find.text(vacancy.employer), findsOneWidget);
    expect(find.text('О предложении'), findsOneWidget);
    expect(find.byKey(const Key('job-bot')), findsOneWidget);
    expect(find.text('Откликнуться через бота'), findsOneWidget);
    expect(state.isSaved(vacancy.id), isFalse);

    // Сохраняем отклик.
    await tester.tap(find.byKey(const Key('job-save')));
    await tester.pumpAndSettle();
    expect(state.isSaved(vacancy.id), isTrue);
    expect(state.applicationsCount, 1);
    expect(find.text('Сохранено в «Мои отклики»'), findsOneWidget);

    // Повторное сохранение не создаёт дубль.
    final again = await state.saveApplication(
      id: vacancy.id,
      title: vacancy.title,
      employer: vacancy.employer,
      city: vacancy.city,
    );
    expect(again, isFalse);
    expect(state.applicationsCount, 1);

    // Спрашиваем у ИИ: открывается шторка, приходит ответ и пометка о проверке модератором.
    await tester.tap(find.byKey(const Key('job-ai-card')));
    await tester.pumpAndSettle();
    expect(api.explainCalls, 1);
    expect(api.explainRequests.single['title'], vacancy.title);
    expect(
      find.text('Коротко: расстановка книг и помощь читателям.'),
      findsOneWidget,
    );
    expect(
      find.textContaining('Пояснение проверено модератором'),
      findsOneWidget,
    );
  });

  testWidgets('Каталог: поиск, возраст и сброс фильтров', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 2400);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const JobsScreen()));
    await tester.pumpAndSettle();

    expect(find.text(pluralVacancies(state.vacancies.length)), findsOneWidget);

    // Поиск по городу.
    await tester.enterText(find.byKey(const Key('jobs-search')), 'Могилев');
    await tester.pumpAndSettle();
    expect(state.query, 'Могилев');
    final byQuery = filterVacancies(state.vacancies, query: 'Могилев');
    expect(byQuery, isNotEmpty);
    expect(find.text(pluralVacancies(byQuery.length)), findsOneWidget);
    expect(find.text('Сбросить фильтры'), findsOneWidget);

    // Возраст 16 лет — остаются только предложения с minAge <= 16.
    await tester.tap(find.widgetWithText(ChoiceChip, '16 лет'));
    await tester.pumpAndSettle();
    expect(state.age, 16);
    final byQueryAndAge = filterVacancies(
      state.vacancies,
      query: 'Могилев',
      age: 16,
    );
    expect(
      byQueryAndAge.every((v) => v.minAge == null || v.minAge! <= 16),
      isTrue,
    );
    expect(find.text(pluralVacancies(byQueryAndAge.length)), findsOneWidget);

    // Повторное нажатие на тот же возраст снимает фильтр.
    await tester.tap(find.widgetWithText(ChoiceChip, '16 лет'));
    await tester.pumpAndSettle();
    expect(state.age, isNull);
    expect(find.text(pluralVacancies(byQuery.length)), findsOneWidget);

    // Сброс фильтров очищает поиск и возраст.
    await tester.tap(find.text('Сбросить фильтры'));
    await tester.pumpAndSettle();
    expect(state.filtersActive, isFalse);
    expect(state.query, isEmpty);
    expect(state.age, isNull);
    expect(find.text(pluralVacancies(state.vacancies.length)), findsOneWidget);
    expect(find.text('Сбросить фильтры'), findsNothing);
  });

  testWidgets('Каталог: карта Беларуси выбирает регион касанием', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 1900);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const JobsScreen()));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('region-map-card')), findsOneWidget);
    expect(find.text('Выбери регион'), findsOneWidget);
    expect(
      state.regionCounts.values.fold<int>(0, (sum, value) => sum + value),
      state.openVacancies.length,
    );

    final mapFinder = find.byKey(const Key('belarus-region-map'));
    expect(mapFinder, findsOneWidget);
    Future<void> tapMap(double x, double y) async {
      final mapRect = tester.getRect(mapFinder);
      await tester.tapAt(
        mapRect.topLeft +
            Offset(x / 640 * mapRect.width, y / 560 * mapRect.height),
      );
      await tester.pumpAndSettle();
    }

    // Касание по Минску на карте выбирает отдельный город.
    await tapMap(296.4, 261.8);
    expect(state.region, 'minsk-city');
    final minskVacancies = filterVacancies(
      state.vacancies,
      region: 'minsk-city',
    );
    expect(minskVacancies, isNotEmpty);
    expect(
      find.text('Минск: ${pluralVacancies(minskVacancies.length)}.'),
      findsOneWidget,
    );

    // Касание по Гомельской области переключает регион и обновляет список.
    await tapMap(426.3, 435.3);
    expect(state.region, 'gomel');
    final gomelVacancies = filterVacancies(state.vacancies, region: 'gomel');
    expect(gomelVacancies, isNotEmpty);
    expect(
      find.text(
        'Гомельская область: ${pluralVacancies(gomelVacancies.length)}.',
      ),
      findsOneWidget,
    );
    expect(state.availableCities, contains('Гомель'));
    expect(state.availableCities, isNot(contains('Минск')));

    // Кнопка «Вся Беларусь» снимает региональный фильтр.
    await tester.tap(find.byKey(const Key('region-chip-all')));
    await tester.pumpAndSettle();
    expect(state.region, isEmpty);
    expect(state.filtersActive, isFalse);
  });

  testWidgets('Карта: тактильный отклик чипа и reduced motion', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 1900);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const JobsScreen()));
    await tester.pumpAndSettle();

    final allChip = find.byKey(const Key('region-chip-all'));
    final press = await tester.startGesture(tester.getCenter(allChip));
    await tester.pump(const Duration(milliseconds: 160));
    final pressedScale = tester.widget<AnimatedScale>(
      find.descendant(of: allChip, matching: find.byType(AnimatedScale)),
    );
    expect(
      pressedScale.scale,
      lessThan(1),
      reason: 'При касании чип слегка сжимается',
    );
    await press.up();
    await tester.pumpAndSettle();
    final releasedScale = tester.widget<AnimatedScale>(
      find.descendant(of: allChip, matching: find.byType(AnimatedScale)),
    );
    expect(releasedScale.scale, 1);

    // Включаем режим уменьшения движения: выбор региона применяется сразу, без промежуточных анимаций.
    await tester.pumpWidget(
      _harness(
        state,
        Builder(
          builder: (context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: const JobsScreen(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final mapFinder = find.byKey(const Key('belarus-region-map'));
    final mapRect = tester.getRect(mapFinder);
    await tester.tapAt(
      mapRect.topLeft +
          Offset(426.3 / 640 * mapRect.width, 435.3 / 560 * mapRect.height),
    );
    await tester.pump();
    expect(state.region, 'gomel');
    final gomelVacancies = filterVacancies(state.vacancies, region: 'gomel');
    expect(
      find.text(
        'Гомельская область: ${pluralVacancies(gomelVacancies.length)}.',
      ),
      findsOneWidget,
    );
    final statusSwitcher = tester.widget<AnimatedSwitcher>(
      find.descendant(
        of: find.byKey(const Key('region-map-card')),
        matching: find.byType(AnimatedSwitcher),
      ),
    );
    expect(
      statusSwitcher.duration,
      Duration.zero,
      reason: 'При reduced motion подпись меняется без анимации',
    );
  });

  testWidgets('Каталог: пустой результат показывает подсказку', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 2400);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const JobsScreen()));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const Key('jobs-search')),
      'несуществующая вакансия 12345',
    );
    await tester.pumpAndSettle();
    expect(state.filteredVacancies, isEmpty);
    expect(find.text('Пока ничего не нашлось'), findsOneWidget);
    expect(find.text('Сбросить фильтры'), findsWidgets);
  });

  testWidgets('Форма организации: валидация и успешная отправка заявки', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 932);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const SubmitScreen()));
    await tester.pumpAndSettle();

    expect(find.text('Добавить предложение на проверку'), findsOneWidget);

    // Пустая форма не отправляется.
    await _scrollTo(tester, find.byKey(const Key('submit-button')));
    await tester.tap(find.byKey(const Key('submit-button')));
    await tester.pumpAndSettle();
    expect(api.submissions, isEmpty);

    Future<void> fill(String key, String value) async {
      final finder = find.byKey(Key(key));
      await _scrollTo(tester, finder);
      await tester.enterText(finder, value);
      await tester.pump();
    }

    await fill('submit-title', 'Помощник в библиотеке');
    await fill('submit-employer', 'Городская библиотека № 1');
    await fill('submit-city', 'Минск');

    // Выбираем категорию каталога из списка.
    final category = find.byKey(const Key('submit-category'));
    await _scrollTo(tester, category);
    await tester.tap(category);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Первая работа').last);
    await tester.pumpAndSettle();

    await fill('submit-pay', 'от 10 руб./час');
    await fill('submit-gsz', 'https://gsz.gov.by/registration/vacancy/123');
    await fill(
      'submit-description',
      'Расстановка книг, помощь читателям, 4 часа в день.',
    );

    await _scrollTo(tester, find.byKey(const Key('submit-button')));
    await tester.tap(find.byKey(const Key('submit-button')));
    await tester.pumpAndSettle();

    expect(api.submissions.length, 1);
    final sent = api.submissions.single;
    expect(sent['title'], 'Помощник в библиотеке');
    expect(sent['employer'], 'Городская библиотека № 1');
    expect(sent['city'], 'Минск');
    expect(sent['catalogCategory'], 'Первая работа');
    expect(sent['offerType'], 'vacancy');
    expect(sent['pay'], 'от 10 руб./час');
    expect(sent['gszUrl'], 'https://gsz.gov.by/registration/vacancy/123');
    expect(
      sent['description'],
      'Расстановка книг, помощь читателям, 4 часа в день.',
    );
    expect(sent['website'], '');

    expect(find.text('Заявка отправлена'), findsOneWidget);
    await tester.tap(find.text('Понятно'));
    await tester.pumpAndSettle();
    expect(find.text('Заявка отправлена'), findsNothing);
  });

  testWidgets('Ошибка сервера при отправке формы показывается пользователю', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 932);
    final api = FakeProstartApi()
      ..submitError = const ApiException(
        'Слишком много заявок. Попробуй позже.',
      );
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const SubmitScreen()));
    await tester.pumpAndSettle();

    Future<void> fill(String key, String value) async {
      final finder = find.byKey(Key(key));
      await _scrollTo(tester, finder);
      await tester.enterText(finder, value);
      await tester.pump();
    }

    await fill('submit-title', 'Стажировка');
    await fill('submit-employer', 'ООО Ромашка');
    await fill('submit-city', 'Гомель');

    final category = find.byKey(const Key('submit-category'));
    await _scrollTo(tester, category);
    await tester.tap(category);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Стажировки').last);
    await tester.pumpAndSettle();

    // Тип «Программа / стажировка» не требует ссылку ГСЗ.
    final offerType = find.byWidgetPredicate(
      (widget) =>
          widget is DropdownButtonFormField<String> &&
          widget.initialValue == 'vacancy',
    );
    await _scrollTo(tester, offerType);
    await tester.tap(offerType);
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Программа / студотряд').last);
    await tester.pumpAndSettle();
    expect(find.text('Ссылка на запись ГСЗ (если есть)'), findsOneWidget);

    await fill('submit-pay', 'по условиям организатора');
    await fill('submit-description', 'Учебная стажировка на 2 недели.');

    await _scrollTo(tester, find.byKey(const Key('submit-button')));
    await tester.tap(find.byKey(const Key('submit-button')));
    await tester.pumpAndSettle();

    expect(api.submissions, isEmpty);
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 900));
    await tester.pumpAndSettle();
    expect(find.text('НЕ УДАЛОСЬ ОТПРАВИТЬ'), findsOneWidget);
    expect(find.text('Слишком много заявок. Попробуй позже.'), findsOneWidget);
  });

  testWidgets('«Мои отклики»: статус актуальности и удаление', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester, height: 1100);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    final vacancy = state.openVacancies.first;
    await tester.runAsync(
      () => state.saveApplication(
        id: vacancy.id,
        title: vacancy.title,
        employer: vacancy.employer,
        city: vacancy.city,
      ),
    );

    await tester.pumpWidget(_harness(state, const MyApplicationsScreen()));
    await tester.pumpAndSettle();

    expect(find.text('1 отклик'), findsOneWidget);
    expect(find.text(vacancy.title), findsOneWidget);
    expect(find.text('Актуально'), findsOneWidget);

    await tester.tap(find.text('Удалить'));
    await tester.pumpAndSettle();
    expect(state.applicationsCount, 0);
    expect(find.text('Пока нет откликов'), findsOneWidget);
  });

  testWidgets('Переключение темы меняет яркость оформления', (
    WidgetTester tester,
  ) async {
    _phoneSurface(tester);
    final api = FakeProstartApi(offline: true);
    final state = await _loadedState(tester, api);
    await tester.pumpWidget(_harness(state, const JobsScreen()));
    await tester.pumpAndSettle();

    expect(state.themeMode, ThemeMode.system);
    await tester.runAsync(() => state.setThemeMode(ThemeMode.dark));
    await tester.pumpAndSettle();
    expect(state.themeMode, ThemeMode.dark);
    final context = tester.element(find.byType(JobsScreen));
    expect(Theme.of(context).brightness, Brightness.dark);
    // В тёмной теме фон соответствует фирменной палитре.
    expect(context.palette.bg, AppPalette.dark.bg);
  });
}
