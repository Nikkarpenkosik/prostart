import 'package:material_ui/material_ui.dart';

import '../responsive.dart';
import '../theme.dart';
import 'common.dart';

/// Акцентная тема шапки внутреннего раздела (как `.subpage-hero` на сайте).
enum SubpageTone { green, gold, red }

/// Светлая шапка внутреннего экрана в стиле сайта: левая цветная линия,
/// мягкий градиент, декоративные кольца справа, заголовок с красным акцентом.
class SubpageHero extends StatelessWidget {
  const SubpageHero({
    super.key,
    required this.eyebrow,
    required this.title,
    this.titleAccent,
    required this.text,
    this.icon,
    this.trailing,
    this.tone = SubpageTone.green,
  });

  final String eyebrow;
  final String title;
  final String? titleAccent;
  final String text;
  final IconData? icon;
  final Widget? trailing;
  final SubpageTone tone;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final accent = switch (tone) {
      SubpageTone.green => p.brightness == Brightness.light ? p.primary : p.accent,
      SubpageTone.gold => p.goldText,
      SubpageTone.red => p.red,
    };
    final pad = context.fluidSize(16, 32);
    final titleSize = context.fluidSize(28, 46);
    return Container(
      width: double.infinity,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: const BorderRadius.horizontal(right: Radius.circular(22)),
        border: Border.all(color: p.line),
        gradient: LinearGradient(
          begin: Alignment.centerLeft,
          end: Alignment.centerRight,
          colors: <Color>[p.surfaceSoft, p.surface, p.surface],
          stops: const <double>[0, 0.68, 1],
        ),
        boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 36, offset: const Offset(0, 14))],
      ),
      child: Stack(
        children: <Widget>[
          Positioned(
            left: 0,
            top: 0,
            bottom: 0,
            width: 5,
            child: ColoredBox(color: accent),
          ),
          Positioned(
            right: -54,
            top: 0,
            bottom: 0,
            child: Center(
              child: CustomPaint(
                size: const Size(210, 250),
                painter: _HeroRingsPainter(accent: accent, red: p.red, gold: p.gold),
              ),
            ),
          ),
          if (icon != null)
            Positioned(
              right: 4,
              top: 0,
              bottom: 0,
              child: Center(child: Icon(icon, size: 48, color: accent.withValues(alpha: 0.32))),
            ),
          Padding(
            padding: EdgeInsets.fromLTRB(pad + 4, pad + 8, pad + 8, pad + 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Eyebrow(eyebrow, color: accent),
                const SizedBox(height: 14),
                Text(
                  title,
                  style: AppText.h1(p).copyWith(
                    fontSize: titleSize,
                    height: 1.02,
                    letterSpacing: context.layoutWidth < 360 ? -0.8 : -1.3,
                  ),
                ),
                if (titleAccent != null)
                  Text(
                    titleAccent!,
                    style: AppText.h1(p).copyWith(
                      fontSize: titleSize,
                      height: 1.05,
                      letterSpacing: context.layoutWidth < 360 ? -0.8 : -1.3,
                      color: p.red,
                    ),
                  ),
                const SizedBox(height: 12),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 560),
                  child: Text(
                    text,
                    style: AppText.bodyText(p).copyWith(fontSize: context.fluidSize(14, 16), height: 1.65, color: p.inkSoft),
                  ),
                ),
                if (trailing != null) ...<Widget>[
                  const SizedBox(height: 14),
                  trailing!,
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HeroRingsPainter extends CustomPainter {
  const _HeroRingsPainter({required this.accent, required this.red, required this.gold});

  final Color accent;
  final Color red;
  final Color gold;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width * 0.68, size.height / 2);
    void ring(double radius, Color color, double opacity, double stroke) {
      canvas.drawCircle(
        center,
        radius,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..color = color.withValues(alpha: opacity),
      );
    }

    ring(66, accent, 0.22, 1.4);
    ring(94, red, 0.32, 1.4);
    ring(146, gold, 0.4, 1.4);
  }

  @override
  bool shouldRepaint(covariant _HeroRingsPainter oldDelegate) =>
      oldDelegate.accent != accent || oldDelegate.red != red || oldDelegate.gold != gold;
}
