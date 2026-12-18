import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';

import 'data/app_state.dart';
import 'screens/root_shell.dart';
import 'theme.dart';
import 'widgets/common.dart';
import 'widgets/winter_backdrop.dart';

/// Корневой виджет: тема (светлая/тёмная/системная), локализация и заставка до загрузки данных.
class ProstartApp extends StatefulWidget {
  const ProstartApp({super.key, required this.state});

  final AppState state;

  @override
  State<ProstartApp> createState() => _ProstartAppState();
}

class _ProstartAppState extends State<ProstartApp> {
  @override
  void initState() {
    super.initState();
    widget.state.init();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.state,
      builder: (context, _) {
        return AppScope(
          state: widget.state,
          child: MaterialApp(
            title: 'ПРОСТАРТ',
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light,
            darkTheme: AppTheme.dark,
            themeMode: widget.state.themeMode,
            locale: const Locale('ru', 'RU'),
            supportedLocales: const <Locale>[Locale('ru', 'RU'), Locale('en', 'US')],
            localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            builder: (context, child) => WinterBackdrop(child: child ?? const SizedBox.shrink()),
            home: widget.state.initializing ? const SplashScreen() : const RootShell(),
          ),
        );
      },
    );
  }
}

/// Фирменная заставка на время чтения сохранённых данных: эмблема БРСМ и название.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: p.surface,
                shape: BoxShape.circle,
                border: Border.all(color: p.primary.withValues(alpha: 0.25), width: 1.5),
                boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 30, offset: const Offset(0, 10))],
              ),
              child: const AppLogo(size: 92),
            ),
            const SizedBox(height: 22),
            Text.rich(
              TextSpan(
                children: <InlineSpan>[
                  TextSpan(text: 'ПРО', style: AppText.h1(p).copyWith(fontSize: 34, letterSpacing: -0.4, color: p.ink)),
                  TextSpan(text: 'СТАРТ', style: AppText.h1(p).copyWith(fontSize: 34, letterSpacing: -0.4, color: p.red)),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'ВОЗМОЖНОСТИ РЯДОМ',
              style: AppText.eyebrow(p).copyWith(fontSize: 10.5, letterSpacing: 1.5, color: p.muted),
            ),
            const SizedBox(height: 34),
            SizedBox(
              width: 26,
              height: 26,
              child: CircularProgressIndicator(strokeWidth: 2.6, color: p.primary),
            ),
          ],
        ),
      ),
    );
  }
}
