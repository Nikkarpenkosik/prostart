import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

/// Фирменная палитра ПРОСТАРТ (совпадает с CSS-переменными сайта styles.css).
@immutable
class AppPalette extends ThemeExtension<AppPalette> {
  const AppPalette({
    required this.bg,
    required this.surface,
    required this.surfaceSoft,
    required this.tint,
    required this.ink,
    required this.inkSoft,
    required this.muted,
    required this.line,
    required this.primary,
    required this.primaryDark,
    required this.onPrimary,
    required this.accent,
    required this.gold,
    required this.goldText,
    required this.red,
    required this.redSoft,
    required this.greenSoft,
    required this.goldSoft,
    required this.blue,
    required this.shadow,
    required this.brightness,
  });

  final Color bg;
  final Color surface;
  final Color surfaceSoft;
  final Color tint;
  final Color ink;
  final Color inkSoft;
  final Color muted;
  final Color line;
  final Color primary;
  final Color primaryDark;
  final Color onPrimary;
  final Color accent;
  final Color gold;
  final Color goldText;
  final Color red;
  final Color redSoft;
  final Color greenSoft;
  final Color goldSoft;
  final Color blue;
  final Color shadow;
  final Brightness brightness;

  /// Светлая палитра — значения CSS-переменных сайта (winter.css + styles.css).
  static const AppPalette light = AppPalette(
    bg: Color(0xFFDDEDF0),
    surface: Color(0xFFFFFFFE),
    surfaceSoft: Color(0xFFF1F6F2),
    tint: Color(0xFFFBF4DC),
    ink: Color(0xFF181A18),
    inkSoft: Color(0xFF434842),
    muted: Color(0xFF4E5D53),
    line: Color(0xFFC2CEC5),
    primary: Color(0xFF286E44),
    primaryDark: Color(0xFF1E5538),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFF286E44),
    gold: Color(0xFFF5C036),
    goldText: Color(0xFF745514),
    red: Color(0xFFC10328),
    redSoft: Color(0xFFFBECEF),
    greenSoft: Color(0xFFE8F1EB),
    goldSoft: Color(0xFFFBF4DC),
    blue: Color(0xFF3F6380),
    shadow: Color(0x1C1E5538),
    brightness: Brightness.light,
  );

  /// Тёмная палитра — значения `:root[data-theme="dark"]` из winter.css.
  static const AppPalette dark = AppPalette(
    bg: Color(0xFF15251C),
    surface: Color(0xFF1D281F),
    surfaceSoft: Color(0xFF26352A),
    tint: Color(0xFF39331F),
    ink: Color(0xFFF1F2ED),
    inkSoft: Color(0xFFC7CDC3),
    muted: Color(0xFFB7C4BA),
    line: Color(0xFF46534A),
    primary: Color(0xFF286E44),
    primaryDark: Color(0xFF1E5538),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFF79C98E),
    gold: Color(0xFFF5C036),
    goldText: Color(0xFFF5C036),
    red: Color(0xFFEF8C9C),
    redSoft: Color(0xFF3A2426),
    greenSoft: Color(0xFF1F3327),
    goldSoft: Color(0xFF332D1E),
    blue: Color(0xFF86B4E6),
    shadow: Color(0x66000000),
    brightness: Brightness.dark,
  );

  @override
  AppPalette copyWith({
    Color? bg,
    Color? surface,
    Color? surfaceSoft,
    Color? tint,
    Color? ink,
    Color? inkSoft,
    Color? muted,
    Color? line,
    Color? primary,
    Color? primaryDark,
    Color? onPrimary,
    Color? accent,
    Color? gold,
    Color? goldText,
    Color? red,
    Color? redSoft,
    Color? greenSoft,
    Color? goldSoft,
    Color? blue,
    Color? shadow,
    Brightness? brightness,
  }) {
    return AppPalette(
      bg: bg ?? this.bg,
      surface: surface ?? this.surface,
      surfaceSoft: surfaceSoft ?? this.surfaceSoft,
      tint: tint ?? this.tint,
      ink: ink ?? this.ink,
      inkSoft: inkSoft ?? this.inkSoft,
      muted: muted ?? this.muted,
      line: line ?? this.line,
      primary: primary ?? this.primary,
      primaryDark: primaryDark ?? this.primaryDark,
      onPrimary: onPrimary ?? this.onPrimary,
      accent: accent ?? this.accent,
      gold: gold ?? this.gold,
      goldText: goldText ?? this.goldText,
      red: red ?? this.red,
      redSoft: redSoft ?? this.redSoft,
      greenSoft: greenSoft ?? this.greenSoft,
      goldSoft: goldSoft ?? this.goldSoft,
      blue: blue ?? this.blue,
      shadow: shadow ?? this.shadow,
      brightness: brightness ?? this.brightness,
    );
  }

  @override
  AppPalette lerp(ThemeExtension<AppPalette>? other, double t) {
    if (other is! AppPalette) return this;
    return AppPalette(
      bg: Color.lerp(bg, other.bg, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceSoft: Color.lerp(surfaceSoft, other.surfaceSoft, t)!,
      tint: Color.lerp(tint, other.tint, t)!,
      ink: Color.lerp(ink, other.ink, t)!,
      inkSoft: Color.lerp(inkSoft, other.inkSoft, t)!,
      muted: Color.lerp(muted, other.muted, t)!,
      line: Color.lerp(line, other.line, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primaryDark: Color.lerp(primaryDark, other.primaryDark, t)!,
      onPrimary: Color.lerp(onPrimary, other.onPrimary, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      gold: Color.lerp(gold, other.gold, t)!,
      goldText: Color.lerp(goldText, other.goldText, t)!,
      red: Color.lerp(red, other.red, t)!,
      redSoft: Color.lerp(redSoft, other.redSoft, t)!,
      greenSoft: Color.lerp(greenSoft, other.greenSoft, t)!,
      goldSoft: Color.lerp(goldSoft, other.goldSoft, t)!,
      blue: Color.lerp(blue, other.blue, t)!,
      shadow: Color.lerp(shadow, other.shadow, t)!,
      brightness: t < 0.5 ? brightness : other.brightness,
    );
  }
}

extension PaletteContext on BuildContext {
  AppPalette get palette => Theme.of(this).extension<AppPalette>() ?? AppPalette.light;
}

/// Типографика: Onest для заголовков, Manrope для текста.
class AppText {
  static const String display = 'Onest';
  static const String body = 'Manrope';

  static TextStyle h1(AppPalette p) =>
      TextStyle(fontFamily: display, fontSize: 34, height: 1.08, fontWeight: FontWeight.w800, color: p.ink, letterSpacing: -0.9);
  static TextStyle h1Small(AppPalette p) =>
      TextStyle(fontFamily: display, fontSize: 28, height: 1.1, fontWeight: FontWeight.w800, color: p.ink, letterSpacing: -0.6);
  static TextStyle h2(AppPalette p) =>
      TextStyle(fontFamily: display, fontSize: 23, height: 1.16, fontWeight: FontWeight.w800, color: p.ink, letterSpacing: -0.4);
  static TextStyle h3(AppPalette p) =>
      TextStyle(fontFamily: display, fontSize: 18, height: 1.25, fontWeight: FontWeight.w700, color: p.ink, letterSpacing: -0.2);
  static TextStyle title(AppPalette p) =>
      TextStyle(fontFamily: display, fontSize: 15.5, height: 1.3, fontWeight: FontWeight.w700, color: p.ink);
  static TextStyle bodyText(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 14.5, height: 1.5, fontWeight: FontWeight.w400, color: p.inkSoft);
  static TextStyle bodyStrong(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 14.5, height: 1.4, fontWeight: FontWeight.w600, color: p.ink);
  static TextStyle small(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 12.5, height: 1.4, fontWeight: FontWeight.w500, color: p.muted);
  static TextStyle label(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 13, height: 1.3, fontWeight: FontWeight.w600, color: p.inkSoft);
  static TextStyle eyebrow(AppPalette p) => TextStyle(
        fontFamily: body,
        fontSize: 11.5,
        height: 1.3,
        fontWeight: FontWeight.w800,
        letterSpacing: 1.3,
        color: p.accent,
      );
  static TextStyle button(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 14.5, height: 1.2, fontWeight: FontWeight.w700, color: p.ink);
  static TextStyle pay(AppPalette p) =>
      TextStyle(fontFamily: body, fontSize: 15, height: 1.25, fontWeight: FontWeight.w800, color: p.brightness == Brightness.light ? p.primary : p.accent);
}

class AppTheme {
  static ThemeData get light => _build(AppPalette.light);
  static ThemeData get dark => _build(AppPalette.dark);

  static ThemeData _build(AppPalette p) {
    final isDark = p.brightness == Brightness.dark;
    final scheme = ColorScheme(
      brightness: p.brightness,
      primary: p.primary,
      onPrimary: p.onPrimary,
      primaryContainer: p.greenSoft,
      onPrimaryContainer: p.ink,
      secondary: p.accent,
      onSecondary: p.brightness == Brightness.light ? Colors.white : const Color(0xFF0D2415),
      secondaryContainer: p.greenSoft,
      onSecondaryContainer: p.ink,
      tertiary: p.gold,
      onTertiary: const Color(0xFF241B00),
      error: p.red,
      onError: Colors.white,
      errorContainer: p.redSoft,
      onErrorContainer: p.ink,
      surface: p.surface,
      onSurface: p.ink,
      surfaceContainerHighest: p.surfaceSoft,
      onSurfaceVariant: p.inkSoft,
      outline: p.line,
      outlineVariant: p.line,
      shadow: Colors.black,
      scrim: Colors.black,
      inverseSurface: p.ink,
      onInverseSurface: p.bg,
      inversePrimary: p.accent,
    );

    final base = ThemeData(
      useMaterial3: true,
      brightness: p.brightness,
      colorScheme: scheme,
      // Фон рисует WinterBackdrop (лес и снег из winter.css) под навигатором приложения.
      scaffoldBackgroundColor: Colors.transparent,
      fontFamily: AppText.body,
      splashFactory: InkRipple.splashFactory,
      visualDensity: VisualDensity.standard,
    );

    final textTheme = base.textTheme.apply(
      fontFamily: AppText.body,
      bodyColor: p.ink,
      displayColor: p.ink,
    ).copyWith(
      displayLarge: AppText.h1(p),
      displayMedium: AppText.h1Small(p),
      headlineMedium: AppText.h2(p),
      headlineSmall: AppText.h3(p),
      titleLarge: AppText.title(p).copyWith(fontSize: 18),
      titleMedium: AppText.title(p),
      titleSmall: AppText.bodyStrong(p).copyWith(fontSize: 13.5),
      bodyLarge: AppText.bodyText(p).copyWith(fontSize: 15),
      bodyMedium: AppText.bodyText(p),
      bodySmall: AppText.small(p),
      labelLarge: AppText.button(p),
      labelMedium: AppText.label(p),
      labelSmall: AppText.small(p).copyWith(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.6),
    );

    final inputBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: p.line),
    );

    final buttonShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));

    return base.copyWith(
      textTheme: textTheme,
      extensions: <ThemeExtension<dynamic>>[p],
      dividerColor: p.line,
      dividerTheme: DividerThemeData(color: p.line, thickness: 1, space: 1),
      appBarTheme: AppBarTheme(
        backgroundColor: p.bg,
        foregroundColor: p.ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        iconTheme: IconThemeData(color: p.ink, size: 24),
        titleTextStyle: TextStyle(fontFamily: AppText.display, fontSize: 19, fontWeight: FontWeight.w700, color: p.ink),
        systemOverlayStyle: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      ),
      cardTheme: CardThemeData(
        color: p.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: p.line)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: p.surface,
        hintStyle: AppText.bodyText(p).copyWith(color: p.muted),
        labelStyle: AppText.label(p).copyWith(color: p.muted),
        floatingLabelStyle: AppText.label(p).copyWith(color: p.accent),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        border: inputBorder,
        enabledBorder: inputBorder,
        focusedBorder: inputBorder.copyWith(borderSide: BorderSide(color: p.accent, width: 1.6)),
        errorBorder: inputBorder.copyWith(borderSide: BorderSide(color: p.red)),
        focusedErrorBorder: inputBorder.copyWith(borderSide: BorderSide(color: p.red, width: 1.6)),
        errorStyle: TextStyle(fontFamily: AppText.body, fontSize: 12.5, fontWeight: FontWeight.w600, color: p.red, height: 1.3),
        prefixIconColor: p.muted,
        suffixIconColor: p.muted,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: p.primary,
          foregroundColor: p.onPrimary,
          disabledBackgroundColor: p.primary.withValues(alpha: 0.45),
          disabledForegroundColor: p.onPrimary.withValues(alpha: 0.8),
          minimumSize: const Size(48, 52),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: buttonShape,
          textStyle: AppText.button(p).copyWith(color: p.onPrimary, fontSize: 15),
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: p.ink,
          backgroundColor: p.surface,
          minimumSize: const Size(48, 52),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: buttonShape,
          side: BorderSide(color: p.line),
          textStyle: AppText.button(p).copyWith(fontSize: 15),
          elevation: 0,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: p.primary,
          textStyle: AppText.button(p).copyWith(color: p.brightness == Brightness.light ? p.primary : p.accent),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(foregroundColor: p.ink, highlightColor: p.greenSoft),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: p.surface,
        selectedColor: p.primary,
        disabledColor: p.surfaceSoft,
        side: BorderSide(color: p.line),
        labelStyle: AppText.label(p),
        secondaryLabelStyle: AppText.label(p).copyWith(color: p.onPrimary),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
        showCheckmark: false,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: p.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        height: 66,
        indicatorColor: p.greenSoft,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(size: 24, color: selected ? (isDark ? p.accent : p.primary) : p.muted);
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontFamily: AppText.body,
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
            color: selected ? (isDark ? p.accent : p.primary) : p.muted,
          );
        }),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: p.surface,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: p.line,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: p.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        titleTextStyle: AppText.h3(p),
        contentTextStyle: AppText.bodyText(p),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: p.ink,
        actionTextColor: p.accent,
        contentTextStyle: TextStyle(fontFamily: AppText.body, fontSize: 13.5, fontWeight: FontWeight.w600, color: p.bg),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        insetPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: isDark ? p.accent : p.primary,
        unselectedLabelColor: p.muted,
        indicatorColor: isDark ? p.accent : p.primary,
        dividerColor: p.line,
        labelStyle: TextStyle(fontFamily: AppText.body, fontSize: 14, fontWeight: FontWeight.w800),
        unselectedLabelStyle: TextStyle(fontFamily: AppText.body, fontSize: 14, fontWeight: FontWeight.w600),
      ),
      expansionTileTheme: ExpansionTileThemeData(
        iconColor: p.accent,
        collapsedIconColor: p.muted,
        textColor: p.ink,
        collapsedTextColor: p.ink,
        shape: const Border(),
        collapsedShape: const Border(),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: p.accent),
      listTileTheme: ListTileThemeData(
        iconColor: p.inkSoft,
        textColor: p.ink,
        titleTextStyle: AppText.title(p).copyWith(fontSize: 15),
        subtitleTextStyle: AppText.small(p),
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(color: p.ink, borderRadius: BorderRadius.circular(10)),
        textStyle: TextStyle(fontFamily: AppText.body, fontSize: 12, fontWeight: FontWeight.w600, color: p.bg),
      ),
    );
  }
}

/// Фирменный зелёный — как у кнопок и акцентов сайта.
const LinearGradient brandGradient = LinearGradient(
  begin: Alignment.topLeft,
  end: Alignment.bottomRight,
  colors: <Color>[Color(0xFF286E44), Color(0xFF1E5538)],
);

const LinearGradient goldGradient = LinearGradient(
  begin: Alignment.topLeft,
  end: Alignment.bottomRight,
  colors: <Color>[Color(0xFFFFC06E), Color(0xFFF29A3F)],
);
