import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import 'common.dart';

/// Карточка вакансии в каталоге.
class VacancyCard extends StatelessWidget {
  const VacancyCard({super.key, required this.vacancy, required this.onTap});

  final Vacancy vacancy;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Flexible(
                child: Pill(
                  vacancy.category,
                  background: p.greenSoft,
                  foreground: isLight ? p.primary : p.accent,
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Pill(
                  vacancy.tag,
                  background: p.goldSoft,
                  foreground: p.goldText,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(vacancy.title, style: AppText.h3(p)),
          const SizedBox(height: 4),
          Text(
            vacancy.employer,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppText.bodyText(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w600, color: p.ink),
          ),
          const SizedBox(height: 8),
          Text(
            vacancy.displayShort,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppText.bodyText(p).copyWith(fontSize: 13.5),
          ),
          const SizedBox(height: 14),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(vacancy.displayPay, style: AppText.pay(p)),
                    const SizedBox(height: 4),
                    Row(
                      children: <Widget>[
                        Icon(Icons.place_outlined, size: 14, color: p.muted),
                        const SizedBox(width: 3),
                        Expanded(
                          child: Text(
                            '${vacancy.city} · ${vacancy.displaySchedule}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppText.small(p),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(color: p.surfaceSoft, borderRadius: BorderRadius.circular(999)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text('Подробнее', style: AppText.label(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w700, color: p.ink)),
                    const SizedBox(width: 3),
                    Icon(Icons.arrow_forward_rounded, size: 15, color: p.ink),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
