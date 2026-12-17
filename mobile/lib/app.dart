import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';

import 'data/app_state.dart';
import 'screens/root_shell.dart';
import 'theme.dart';
import 'widgets/common.dart';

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
            home: widget.state.initializing ? const SplashScreen() : const RootShell(),
          ),
        );
      },
    );
  }
}

/// Фирменная заставка на время чтения сохранённых данных.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(gradient: brandGradient),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const AppLogo(size: 92),
              const SizedBox(height: 20),
              const Text(
                'ПРОСТАРТ',
                style: TextStyle(
                  fontFamily: AppText.display,
                  fontSize: 34,
                  height: 1.05,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.2,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'возможности рядом',
                style: TextStyle(
                  fontFamily: AppText.body,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 0.3,
                  color: Colors.white.withValues(alpha: 0.85),
                ),
              ),
              const SizedBox(height: 34),
              const SizedBox(
                width: 26,
                height: 26,
                child: CircularProgressIndicator(strokeWidth: 2.6, color: Colors.white),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
