import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';

/// Карточка вакансии в каталоге — повторяет `.job-card` сайта:
/// белая поверхность, тонкая рамка, категория зелёным, бейдж, нижний блок с зарплатой и стрелкой.
class VacancyCard extends StatelessWidget {
  const VacancyCard({super.key, required this.vacancy, required this.onTap});

  final Vacancy vacancy;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final accent = p.brightness == Brightness.light ? p.primary : p.accent;
    return Container(
      decoration: BoxDecoration(
        color: p.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: p.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(15, 15, 15, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: Row(
                        children: <Widget>[
                          Icon(Icons.work_outline_rounded, size: 15, color: accent),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              vacancy.category.toUpperCase(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: AppText.body,
                                fontSize: 11,
                                height: 1.3,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 0.3,
                                color: accent,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (vacancy.tag.isNotEmpty) ...<Widget>[
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                        decoration: BoxDecoration(color: p.surfaceSoft, borderRadius: BorderRadius.circular(3)),
                        child: Text(
                          vacancy.tag,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: AppText.body,
                            fontSize: 10,
                            height: 1.2,
                            fontWeight: FontWeight.w800,
                            color: p.inkSoft,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 13),
                Text(
                  vacancy.title,
                  style: TextStyle(
                    fontFamily: AppText.display,
                    fontSize: 18,
                    height: 1.28,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.35,
                    color: p.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  vacancy.employer,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.small(p).copyWith(fontSize: 12.5, height: 1.4, fontWeight: FontWeight.w600, color: p.muted),
                ),
                const SizedBox(height: 8),
                Text(
                  vacancy.displayShort,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.6, color: p.inkSoft),
                ),
                const SizedBox(height: 13),
                Container(
                  padding: const EdgeInsets.only(top: 12),
                  decoration: BoxDecoration(border: Border(top: BorderSide(color: p.line))),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: <Widget>[
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              vacancy.displayPay,
                              style: AppText.pay(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w800, color: p.ink),
                            ),
                            const SizedBox(height: 3),
                            Row(
                              children: <Widget>[
                                Icon(Icons.place_outlined, size: 13, color: p.muted),
                                const SizedBox(width: 3),
                                Expanded(
                                  child: Text(
                                    '${vacancy.city} · ${vacancy.displaySchedule}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: AppText.small(p).copyWith(fontSize: 11.5, color: p.muted),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Container(
                        width: 32,
                        height: 32,
                        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: p.line)),
                        alignment: Alignment.center,
                        child: Icon(Icons.arrow_forward_rounded, size: 17, color: p.ink),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
