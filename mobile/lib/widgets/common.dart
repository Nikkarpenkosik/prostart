import 'package:material_ui/material_ui.dart';

import '../data/api_service.dart';
import '../data/app_state.dart';
import '../responsive.dart';
import '../screens/my_applications_screen.dart';
import '../theme.dart';

/// Доступ к состоянию приложения из любого виджета.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope не найден выше по дереву виджетов');
    return scope!.notifier!;
  }

  /// Чтение состояния без подписки на изменения (для обработчиков нажатий).
  static AppState read(BuildContext context) {
    final element = context.getElementForInheritedWidgetOfExactType<AppScope>();
    final scope = element?.widget as AppScope?;
    assert(scope != null, 'AppScope не найден выше по дереву виджетов');
    return scope!.notifier!;
  }
}

void showAppSnack(BuildContext context, String message) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  if (messenger == null) return;
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

/// Эмблема БРСМ из `assets/images/brsm_logo.png` — та же, что в шапке сайта.
class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.size = 38});

  final double size;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/images/brsm_logo.png',
      width: size,
      height: size,
      fit: BoxFit.contain,
      filterQuality: FilterQuality.high,
      semanticLabel: 'Эмблема БРСМ и ПРОСТАРТ',
    );
  }
}

/// Фирменный блок «ПРОСТАРТ»: эмблема, название (ПРО — тёмным, СТАРТ — красным) и подпись.
class BrandRow extends StatelessWidget {
  const BrandRow({super.key, this.logoSize = 38, this.showTagline = true, this.onTap});

  final double logoSize;
  final bool showTagline;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final titleStyle = TextStyle(
      fontFamily: AppText.display,
      fontSize: logoSize * 0.5,
      height: 1.08,
      fontWeight: FontWeight.w800,
      letterSpacing: -0.3,
    );
    final row = Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        AppLogo(size: logoSize),
        SizedBox(width: logoSize * 0.2),
        Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text.rich(
              TextSpan(
                children: <InlineSpan>[
                  TextSpan(text: 'ПРО', style: titleStyle.copyWith(color: p.ink)),
                  TextSpan(text: 'СТАРТ', style: titleStyle.copyWith(color: p.red)),
                ],
              ),
            ),
            if (showTagline)
              Text(
                'ВОЗМОЖНОСТИ РЯДОМ',
                style: TextStyle(
                  fontFamily: AppText.body,
                  fontSize: (logoSize * 0.26).clamp(8.5, 11.0),
                  height: 1.3,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.1,
                  color: p.muted,
                ),
              ),
          ],
        ),
      ],
    );
    if (onTap == null) return row;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: row),
    );
  }
}

/// Белая шапка вкладок, как `.site-header` на сайте: эмблема, название, тема и «Мои отклики».
class AppTopBar extends StatelessWidget {
  const AppTopBar({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final count = state.applicationsCount;
    final side = context.pageSide;
    return Container(
      decoration: BoxDecoration(
        color: p.surface.withValues(alpha: isDark ? 0.95 : 0.94),
        border: Border(bottom: BorderSide(color: p.line)),
        boxShadow: <BoxShadow>[BoxShadow(color: const Color(0xFF1E5538).withValues(alpha: isDark ? 0.0 : 0.07), blurRadius: 24, offset: const Offset(0, 5))],
      ),
      padding: EdgeInsets.fromLTRB(side, 8, side, 8),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Align(
              alignment: Alignment.centerLeft,
              child: BrandRow(
                logoSize: context.layoutWidth >= AppBreakpoints.compact ? 38 : 35,
                showTagline: context.layoutWidth >= AppBreakpoints.compact,
                onTap: () => state.setTabIndex(0),
              ),
            ),
          ),
          IconButton(
            tooltip: isDark ? 'Включить светлую тему' : 'Включить тёмную тему',
            onPressed: () => state.setThemeMode(isDark ? ThemeMode.light : ThemeMode.dark),
            icon: Icon(isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined, color: p.ink),
          ),
          Stack(
            clipBehavior: Clip.none,
            children: <Widget>[
              IconButton(
                tooltip: 'Мои отклики',
                onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const MyApplicationsScreen())),
                icon: Icon(Icons.north_east_rounded, color: p.ink),
              ),
              if (count > 0)
                Positioned(
                  right: 0,
                  top: 2,
                  child: Container(
                    constraints: const BoxConstraints(minWidth: 18),
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    decoration: BoxDecoration(
                      color: p.greenSoft,
                      shape: BoxShape.circle,
                      border: Border.all(color: p.surface, width: 1.5),
                    ),
                    child: Text(
                      count > 99 ? '99+' : '$count',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontFamily: AppText.body, fontSize: 10, height: 1.3, fontWeight: FontWeight.w800, color: p.brightness == Brightness.light ? p.primary : p.accent),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Надзаголовок с фирменной чертой.
class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.onDark = false, this.color});

  final String text;
  final bool onDark;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final fg = color ?? (onDark ? Colors.white : p.accent);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Container(
          width: 20,
          height: 2,
          decoration: BoxDecoration(color: onDark ? Colors.white.withValues(alpha: 0.85) : fg, borderRadius: BorderRadius.circular(2)),
        ),
        const SizedBox(width: 8),
        Flexible(
          child: Text(
            text.toUpperCase(),
            style: AppText.eyebrow(p).copyWith(color: fg),
          ),
        ),
      ],
    );
  }
}

/// Небольшая плашка-пилюля (категория, тег, город).
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.background, this.foreground, this.icon, this.fontSize = 11.5});

  final String label;
  final Color? background;
  final Color? foreground;
  final IconData? icon;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final bg = background ?? p.surfaceSoft;
    final fg = foreground ?? p.inkSoft;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (icon != null) ...<Widget>[
            Icon(icon, size: fontSize + 1.5, color: fg),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontFamily: AppText.body, fontSize: fontSize, height: 1.25, fontWeight: FontWeight.w700, color: fg),
            ),
          ),
        ],
      ),
    );
  }
}

/// Заголовок раздела: надзаголовок, название и пояснение.
class SectionHeader extends StatelessWidget {
  const SectionHeader({super.key, this.eyebrow, required this.title, this.subtitle, this.trailing});

  final String? eyebrow;
  final String title;
  final String? subtitle;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final textColumn = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (eyebrow != null) ...<Widget>[
          Eyebrow(eyebrow!),
          const SizedBox(height: 8),
        ],
        Text(title, style: AppText.h2(p)),
        if (subtitle != null) ...<Widget>[
          const SizedBox(height: 6),
          Text(subtitle!, style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
        ],
      ],
    );
    if (trailing == null) return textColumn;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: <Widget>[
        Expanded(child: textColumn),
        const SizedBox(width: 12),
        trailing!,
      ],
    );
  }
}

/// Универсальная карточка-поверхность с мягкой тенью и рамкой.
class SurfaceCard extends StatelessWidget {
  const SurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color,
    this.radius = 20,
    this.borderColor,
    this.onTap,
    this.shadow = false,
    this.border = true,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color;
  final double radius;
  final Color? borderColor;
  final VoidCallback? onTap;
  final bool shadow;
  final bool border;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radius),
      side: border ? BorderSide(color: borderColor ?? p.line) : BorderSide.none,
    );
    final decorated = DecoratedBox(
      decoration: BoxDecoration(
        color: color ?? p.surface,
        borderRadius: BorderRadius.circular(radius),
        border: border ? Border.fromBorderSide(BorderSide(color: borderColor ?? p.line)) : null,
        boxShadow: shadow
            ? <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 26, offset: const Offset(0, 10))]
            : null,
      ),
      child: Material(
        color: Colors.transparent,
        shape: shape,
        clipBehavior: Clip.antiAlias,
        child: onTap == null
            ? Padding(padding: padding, child: child)
            : InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
      ),
    );
    return decorated;
  }
}

/// Сетевой ресурс сайта с заглушкой при загрузке и ошибке.
class RemoteImage extends StatelessWidget {
  const RemoteImage({
    super.key,
    required this.url,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.radius = 0,
    this.semanticLabel,
  });

  final String url;
  final BoxFit fit;
  final double? width;
  final double? height;
  final double radius;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final resolved = siteAssetUrl(url);
    Widget placeholder({bool loading = false}) => Container(
          width: width,
          height: height,
          color: p.surfaceSoft,
          alignment: Alignment.center,
          child: loading
              ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: p.muted))
              : Icon(Icons.image_outlined, color: p.muted.withValues(alpha: 0.7), size: 34),
        );
    if (resolved.isEmpty) return ClipRRect(borderRadius: BorderRadius.circular(radius), child: placeholder());
    final image = Image.network(
      resolved,
      fit: fit,
      width: width,
      height: height,
      semanticLabel: semanticLabel,
      gaplessPlayback: true,
      loadingBuilder: (context, child, progress) {
        if (progress == null) return child;
        return placeholder(loading: true);
      },
      errorBuilder: (context, error, stackTrace) => placeholder(),
    );
    if (radius <= 0) return image;
    return ClipRRect(borderRadius: BorderRadius.circular(radius), child: image);
  }
}

/// Пустое состояние со значком, текстом и необязательным действием.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.text,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String text;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              width: 74,
              height: 74,
              decoration: BoxDecoration(color: p.surfaceSoft, shape: BoxShape.circle, border: Border.all(color: p.line)),
              child: Icon(icon, size: 32, color: p.muted),
            ),
            const SizedBox(height: 16),
            Text(title, textAlign: TextAlign.center, style: AppText.h3(p)),
            const SizedBox(height: 8),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 340),
              child: Text(text, textAlign: TextAlign.center, style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
            ),
            if (actionLabel != null && onAction != null) ...<Widget>[
              const SizedBox(height: 18),
              FilledButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

/// Маркированный пункт списка с зелёной точкой.
class BulletItem extends StatelessWidget {
  const BulletItem(this.text, {super.key, this.color, this.bold = false});

  final String text;
  final Color? color;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final style = bold
        ? AppText.bodyText(p).copyWith(fontWeight: FontWeight.w700, color: p.ink)
        : AppText.bodyText(p).copyWith(fontSize: 14);
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.only(top: 7, right: 10),
            child: Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(color: color ?? p.accent, shape: BoxShape.circle),
            ),
          ),
          Expanded(child: Text(text, style: style)),
        ],
      ),
    );
  }
}

/// Информационная плашка-предупреждение (модерация, источники, правовая оговорка).
class NoticeBanner extends StatelessWidget {
  const NoticeBanner({super.key, required this.title, required this.text, this.icon = Icons.info_outline_rounded, this.tone = NoticeTone.info});

  final String title;
  final String text;
  final IconData icon;
  final NoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final (Color bg, Color fg, Color border) = switch (tone) {
      NoticeTone.info => (p.greenSoft, p.ink, p.accent.withValues(alpha: 0.25)),
      NoticeTone.warning => (p.goldSoft, p.ink, p.gold.withValues(alpha: 0.35)),
      NoticeTone.danger => (p.redSoft, p.ink, p.red.withValues(alpha: 0.3)),
    };
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16), border: Border.all(color: border)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon, size: 20, color: tone == NoticeTone.danger ? p.red : (tone == NoticeTone.warning ? p.goldText : p.accent)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  title.toUpperCase(),
                  style: AppText.eyebrow(p).copyWith(
                        fontSize: 10.5,
                        color: tone == NoticeTone.danger ? p.red : (tone == NoticeTone.warning ? p.goldText : p.accent),
                      ),
                ),
                const SizedBox(height: 4),
                Text(text, style: AppText.bodyText(p).copyWith(fontSize: 13, color: fg, height: 1.45)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

enum NoticeTone { info, warning, danger }

/// Акцент направления студотрядов из данных сайта (red / blue / gold / green).
Color profileAccent(AppPalette p, String accent) => switch (accent) {
      'red' => p.red,
      'blue' => p.blue,
      'gold' => p.gold,
      _ => p.accent,
    };

/// Иконка направления по ключу из data/jobs.js.
IconData profileIcon(String icon) => switch (icon) {
      'helmet' => Icons.engineering_rounded,
      'graduation' => Icons.school_rounded,
      'medical' => Icons.medical_services_rounded,
      'wheat' => Icons.agriculture_rounded,
      'factory' => Icons.factory_rounded,
      'leaf' => Icons.eco_rounded,
      _ => Icons.groups_rounded,
    };

/// Просмотр изображения на весь экран с зумом.
Future<void> showImageLightbox(BuildContext context, {required String url, String title = '', String caption = ''}) {
  return showDialog<void>(
    context: context,
    barrierColor: Colors.black.withValues(alpha: 0.88),
    builder: (dialogContext) {
      final media = MediaQuery.of(dialogContext);
      final compact = dialogContext.isCompactLayout;
      return Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: EdgeInsets.symmetric(horizontal: compact ? 12 : 32, vertical: compact ? 12 : 32),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: media.size.width > 1200 ? 1120 : media.size.width,
            maxHeight: media.size.height - (compact ? 24 : 64),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Expanded(
                    child: Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontFamily: AppText.display, fontSize: 16, fontWeight: FontWeight.w700, color: Colors.white),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Закрыть просмотр',
                    onPressed: () => Navigator.of(dialogContext).pop(),
                    icon: const Icon(Icons.close_rounded, color: Colors.white),
                  ),
                ],
              ),
              Flexible(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(18),
                  child: InteractiveViewer(
                    minScale: 1,
                    maxScale: 4,
                    child: RemoteImage(url: url, fit: BoxFit.contain, semanticLabel: title),
                  ),
                ),
              ),
              if (caption.isNotEmpty) ...<Widget>[
                const SizedBox(height: 10),
                Text(
                  caption,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontFamily: AppText.body, fontSize: 13, height: 1.4, fontWeight: FontWeight.w500, color: Colors.white70),
                ),
              ],
            ],
          ),
        ),
      );
    },
  );
}

/// Небольшая стрелка-ссылка «Текст ↗» внутри карточек.
class InlineLink extends StatelessWidget {
  const InlineLink({super.key, required this.label, required this.onTap, this.external = true, this.color});

  final String label;
  final VoidCallback onTap;
  final bool external;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final fg = color ?? (p.brightness == Brightness.light ? p.primary : p.accent);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 44),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Flexible(
                child: Text(
                  label,
                  style: AppText.label(p).copyWith(color: fg, fontWeight: FontWeight.w700, decoration: TextDecoration.underline, decorationColor: fg.withValues(alpha: 0.35)),
                ),
              ),
              const SizedBox(width: 3),
              Icon(external ? Icons.north_east_rounded : Icons.arrow_forward_rounded, size: 15, color: fg),
            ],
          ),
        ),
      ),
    );
  }
}
