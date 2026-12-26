import 'package:material_ui/material_ui.dart';

import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';

/// Экран «Новости»: публикации из проверенных открытых источников.
class NewsScreen extends StatelessWidget {
  const NewsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final news = state.news;
    return Scaffold(
      appBar: AppBar(title: const Text('Новости')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: 1000),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Добрые новости',
            title: 'Новости',
            titleAccent: 'и события',
            text: 'Материалы о молодёжи, труде и волонтёрстве из открытых источников — со ссылками на первоисточники.',
            icon: Icons.newspaper_rounded,
          ),
          const SizedBox(height: 18),
          if (news.isEmpty)
            const EmptyState(
              icon: Icons.newspaper_outlined,
              title: 'Новостей пока нет',
              text: 'Потяни вниз на главной, чтобы обновить данные.',
            )
          else
            for (final item in news)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _NewsCard(item: item),
              ),
          const SizedBox(height: 8),
          Text(
            'Публикации открываются на сайтах источников. ПРОСТАРТ не является их автором и даёт ссылку на первоисточник.',
            style: AppText.small(p).copyWith(fontSize: 12, height: 1.45),
          ),
        ],
      ),
    );
  }
}

class _NewsCard extends StatelessWidget {
  const _NewsCard({required this.item});

  final NewsItem item;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final url = safeHttpUrl(item.url);
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      radius: 20,
      onTap: url.isEmpty ? null : () => openHttp(context, url, errorMessage: 'Не удалось открыть публикацию'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Pill(item.sourceName.isEmpty ? 'Открытый источник' : item.sourceName, background: p.surfaceSoft, foreground: p.inkSoft, fontSize: 11.5),
                ),
              ),
              if (item.dateLabel.isNotEmpty) ...<Widget>[
                const SizedBox(width: 8),
                Text(item.dateLabel, style: AppText.small(p).copyWith(fontSize: 12)),
              ],
            ],
          ),
          const SizedBox(height: 10),
          Text(item.title, style: AppText.h3(p).copyWith(fontSize: 17)),
          if (item.summary.isNotEmpty) ...<Widget>[
            const SizedBox(height: 6),
            Text(item.summary, style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.5)),
          ],
          if (url.isNotEmpty) ...<Widget>[
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: <Widget>[
                Text('Открыть источник', style: AppText.label(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w700, color: accentFg)),
                const SizedBox(width: 4),
                Icon(Icons.north_east_rounded, size: 15, color: accentFg),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
