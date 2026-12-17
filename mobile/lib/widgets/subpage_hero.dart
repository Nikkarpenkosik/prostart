import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'common.dart';

/// Крупная фирменная шапка внутреннего экрана (аналог .subpage-hero на сайте).
class SubpageHero extends StatelessWidget {
  const SubpageHero({
    super.key,
    required this.eyebrow,
    required this.title,
    this.titleAccent,
    required this.text,
    this.gradient = brandGradient,
    this.icon,
    this.trailing,
  });

  final String eyebrow;
  final String title;
  final String? titleAccent;
  final String text;
  final Gradient gradient;
  final IconData? icon;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 24),
      decoration: BoxDecoration(
        gradient: gradient,
        borderRadius: BorderRadius.circular(28),
        boxShadow: <BoxShadow>[
          BoxShadow(color: const Color(0xFF0E3B20).withValues(alpha: 0.22), blurRadius: 26, offset: const Offset(0, 12)),
        ],
      ),
      child: Stack(
        clipBehavior: Clip.none,
        children: <Widget>[
          Positioned(
            right: -34,
            top: -38,
            child: Container(
              width: 150,
              height: 150,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: Colors.white.withValues(alpha: 0.12), width: 22),
              ),
            ),
          ),
          if (icon != null)
            Positioned(
              right: 4,
              bottom: 0,
              child: Icon(icon, size: 92, color: Colors.white.withValues(alpha: 0.12)),
            ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Eyebrow(eyebrow, onDark: true),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          title,
                          style: AppText.h1(p).copyWith(color: Colors.white),
                        ),
                        if (titleAccent != null)
                          Text(
                            titleAccent!,
                            style: AppText.h1(p).copyWith(color: const Color(0xFFFFD9A0)),
                          ),
                      ],
                    ),
                  ),
                  if (trailing != null) ...<Widget>[
                    const SizedBox(width: 10),
                    trailing!,
                  ],
                ],
              ),
              const SizedBox(height: 12),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Text(
                  text,
                  style: AppText.bodyText(p).copyWith(color: Colors.white.withValues(alpha: 0.86), fontSize: 14, height: 1.5),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
