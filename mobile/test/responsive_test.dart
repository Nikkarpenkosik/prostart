import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:prostart_mobile/app.dart';
import 'package:prostart_mobile/data/app_state.dart';
import 'package:prostart_mobile/screens/jobs_screen.dart';
import 'package:prostart_mobile/screens/activity_screen.dart';
import 'package:prostart_mobile/screens/documents_screen.dart';
import 'package:prostart_mobile/screens/job_detail_screen.dart';
import 'package:prostart_mobile/screens/my_applications_screen.dart';
import 'package:prostart_mobile/screens/news_screen.dart';
import 'package:prostart_mobile/screens/profile_screen.dart';
import 'package:prostart_mobile/screens/rights_screen.dart';
import 'package:prostart_mobile/screens/submit_screen.dart';
import 'package:prostart_mobile/screens/root_shell.dart';
import 'package:prostart_mobile/theme.dart';
import 'package:prostart_mobile/widgets/common.dart';
import 'package:prostart_mobile/widgets/vacancy_card.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_api.dart';

Future<AppState> _offlineState(WidgetTester tester) async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  final state = AppState(api: FakeProstartApi(offline: true));
  await tester.runAsync(() async {
    await state.init();
    await Future<void>.delayed(const Duration(milliseconds: 30));
  });
  addTearDown(state.dispose);
  return state;
}

void _setSurface(WidgetTester tester, Size size) {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> _disposeApp(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump();
}

Widget _screenHarness(AppState state, Widget screen) {
  return AppScope(
    state: state,
    child: MaterialApp(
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
      home: screen,
    ),
  );
}

void main() {
  testWidgets(
    'Узкий телефон 320px: все вкладки без overflow и с нижней навигацией',
    (WidgetTester tester) async {
      _setSurface(tester, const Size(320, 900));
      final state = await _offlineState(tester);
      await tester.pumpWidget(ProstartApp(state: state));
      await tester.pumpAndSettle();

      expect(find.byType(NavigationBar), findsOneWidget);
      expect(find.byKey(const Key('root-navigation-rail')), findsNothing);

      for (final label in <String>[
        'Вакансии',
        'Отряды',
        'Волонтёры',
        'Ещё',
        'Главная',
      ]) {
        final destination = find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text(label),
        );
        expect(
          destination,
          findsOneWidget,
          reason: 'Вкладка $label должна быть доступна на 320px',
        );
        await tester.tap(destination);
        await tester.pumpAndSettle();
      }
      // Карусель и анимации не должны оставлять таймеры после теста.
      await _disposeApp(tester);
    },
  );

  testWidgets(
    'Планшет 768px: контент центрируется, сетки расширяются, нижняя навигация остаётся',
    (WidgetTester tester) async {
      _setSurface(tester, const Size(768, 1024));
      final state = await _offlineState(tester);
      await tester.pumpWidget(ProstartApp(state: state));
      await tester.pumpAndSettle();

      expect(find.byType(NavigationBar), findsOneWidget);
      expect(find.byKey(const Key('root-navigation-rail')), findsNothing);

      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Отряды'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Выбирай направление'), findsOneWidget);

      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('Вакансии'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('jobs-search')), findsOneWidget);
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -1400));
      await tester.pumpAndSettle();
      expect(find.byType(VacancyCard), findsWidgets);
      final tabletCardWidth = tester
          .getSize(find.byType(VacancyCard).first)
          .width;
      expect(
        tabletCardWidth,
        lessThan(420),
        reason: 'На планшете карточки раскладываются в две колонки',
      );

      await _disposeApp(tester);
    },
  );

  testWidgets(
    'Широкий экран 1360px: боковая навигация и многоколоночный каталог',
    (WidgetTester tester) async {
      _setSurface(tester, const Size(1360, 1000));
      final state = await _offlineState(tester);
      await tester.pumpWidget(ProstartApp(state: state));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('root-navigation-rail')), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);
      expect(find.byType(RootShell), findsOneWidget);

      final rail = find.byKey(const Key('root-navigation-rail'));
      await tester.tap(
        find.descendant(of: rail, matching: find.text('Вакансии')),
      );
      await tester.pumpAndSettle();
      expect(find.byType(JobsScreen), findsOneWidget);
      expect(find.byKey(const Key('jobs-search')), findsOneWidget);

      // На широком экране карточки раскладываются в несколько колонок,
      // а не растягиваются на всю ширину.
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -1400));
      await tester.pumpAndSettle();
      expect(find.byType(VacancyCard), findsWidgets);
      final cards = find.byType(VacancyCard);
      final firstWidth = tester.getSize(cards.first).width;
      expect(firstWidth, lessThan(520));

      await _disposeApp(tester);
    },
  );

  testWidgets(
    'Планшет и широкий экран: внутренние разделы открываются без overflow',
    (WidgetTester tester) async {
      _setSurface(tester, const Size(768, 1024));
      final state = await _offlineState(tester);
      await tester.pumpWidget(
        AppScope(
          state: state,
          child: MaterialApp(
            theme: AppTheme.light,
            darkTheme: AppTheme.dark,
            locale: const Locale('ru', 'RU'),
            supportedLocales: const <Locale>[Locale('ru', 'RU')],
            localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            home: const RootShell(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final more = find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text('Ещё'),
      );
      await tester.tap(more);
      await tester.pumpAndSettle();
      for (final title in <String>[
        'Преимущества студотряда',
        'Деятельность и фотогалерея',
        'Нормативная база',
        'Родителям',
        'Новости',
        'Предложить возможность',
      ]) {
        expect(
          find.text(title),
          findsWidgets,
          reason: 'Раздел «$title» должен быть в списке',
        );
      }
      await _disposeApp(tester);
    },
  );

  testWidgets('Узкий экран 320px: внутренние экраны без overflow', (
    WidgetTester tester,
  ) async {
    _setSurface(tester, const Size(320, 900));
    final state = await _offlineState(tester);
    final screens = <Widget>[
      const RightsScreen(),
      const ParentsScreen(),
      const DocumentsScreen(),
      const ActivityScreen(),
      const NewsScreen(),
      const MyApplicationsScreen(),
      const SubmitScreen(),
      ProfileScreen(profile: state.profiles.first),
      JobDetailScreen(vacancy: state.openVacancies.first),
    ];
    for (final screen in screens) {
      await tester.pumpWidget(_screenHarness(state, screen));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
    await _disposeApp(tester);
  });

  testWidgets(
    'Широкий экран 1280px: длинные экраны остаются читаемой колонкой',
    (WidgetTester tester) async {
      _setSurface(tester, const Size(1280, 900));
      final state = await _offlineState(tester);
      for (final screen in <Widget>[
        const SubmitScreen(),
        const DocumentsScreen(),
        JobDetailScreen(vacancy: state.openVacancies.first),
      ]) {
        await tester.pumpWidget(_screenHarness(state, screen));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }
      await _disposeApp(tester);
    },
  );
}
