import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Зимний фон сайта: `#ddedf0` + `assets/winter-forest.svg` (растровый рендер)
/// и редкие декоративные снежинки, как в winter.css.
class WinterBackdrop extends StatelessWidget {
  const WinterBackdrop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    return Stack(
      fit: StackFit.expand,
      children: <Widget>[
        ColoredBox(color: p.bg),
        ExcludeSemantics(
          child: IgnorePointer(
            child: Opacity(
              opacity: isDark ? 0.22 : 0.52,
              child: Image.asset(
                'assets/images/winter_forest.png',
                fit: BoxFit.cover,
                alignment: const Alignment(-0.16, -1),
                filterQuality: FilterQuality.medium,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            ),
          ),
        ),
        ExcludeSemantics(
          child: IgnorePointer(
            child: LayoutBuilder(
              builder: (context, constraints) {
                final w = constraints.maxWidth;
                final h = constraints.maxHeight;
                final k = isDark ? 0.55 : 1.0;
                return Stack(
                  children: <Widget>[
                    Positioned(
                      left: w * 0.02,
                      top: h * 0.21,
                      child: _Snowflake(size: 54, color: p.brightness == Brightness.light ? const Color(0xFF286E44) : p.accent, opacity: 0.25 * k),
                    ),
                    Positioned(
                      right: w * 0.025,
                      top: h * 0.55,
                      child: _Snowflake(size: 72, color: p.red, opacity: 0.2 * k),
                    ),
                    Positioned(
                      left: w * 0.05,
                      bottom: h * 0.08,
                      child: _Snowflake(size: 38, color: const Color(0xFFB78210), opacity: 0.24 * k),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
        child,
      ],
    );
  }
}

class _Snowflake extends StatelessWidget {
  const _Snowflake({required this.size, required this.color, required this.opacity});

  final double size;
  final Color color;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    return Opacity(
      opacity: opacity.clamp(0.0, 1.0),
      child: CustomPaint(size: Size.square(size), painter: _SnowflakePainter(color)),
    );
  }
}

class _SnowflakePainter extends CustomPainter {
  const _SnowflakePainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2;
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1.6
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    for (var i = 0; i < 6; i++) {
      final angle = i * 3.141592653589793 / 3;
      final direction = Offset.fromDirection(angle);
      final tip = center + direction * radius;
      canvas.drawLine(center, tip, paint);
      // Небольшие ответвления на каждом луче.
      final branchBase = center + direction * (radius * 0.62);
      for (final sign in <double>[-1, 1]) {
        final branchAngle = angle + sign * 0.7;
        final branchTip = branchBase + Offset.fromDirection(branchAngle) * (radius * 0.28);
        canvas.drawLine(branchBase, branchTip, paint);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _SnowflakePainter oldDelegate) => oldDelegate.color != color;
}
