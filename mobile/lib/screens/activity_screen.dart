import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';
import 'documents_screen.dart';

/// Экран «Деятельность студотрядов»: галерея отрядов и календарь трудового семестра.
class ActivityScreen extends StatelessWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final gallery = state.gallery;
    return Scaffold(
      appBar: AppBar(title: const Text('Деятельность')),
      body: RefreshIndicator(
        onRefresh: state.refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: context.pagePadding(top: 4, bottom: 28),
          children: <Widget>[
            const SubpageHero(
              eyebrow: 'Трудовое движение Беларуси',
              title: 'Деятельность',
              titleAccent: 'студотрядов',
              text: 'Команды, учреждения образования и события трудового семестра по всей Беларуси. В галерее — отряды Гомельской области.',
              icon: Icons.photo_library_rounded,
            ),
            const SizedBox(height: 20),
            const SectionHeader(
              eyebrow: 'Фотогалерея',
              title: 'Наши отряды в деле',
              subtitle: 'Нажми на фотографию, чтобы рассмотреть её крупнее.',
            ),
            const SizedBox(height: 14),
            if (gallery.isEmpty)
              const EmptyState(
                icon: Icons.photo_outlined,
                title: 'Фотографий пока нет',
                text: 'Потяни список вниз, чтобы обновить данные с сайта.',
              )
            else
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                padding: EdgeInsets.zero,
                itemCount: gallery.length,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: context.responsiveColumns(compact: 2, medium: 3, expanded: 3, wide: 4),
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: context.layoutWidth >= 900 ? 0.95 : 0.82,
                ),
                itemBuilder: (context, index) {
                  final item = gallery[index];
                  return _GalleryTile(item: item, index: index);
                },
              ),
            const SizedBox(height: 26),
            const SectionHeader(
              eyebrow: 'Календарь трудового семестра',
              title: 'Два ключевых события года',
            ),
            const SizedBox(height: 14),
            const _TimelineRow(
              date: 'Апрель — май',
              title: 'Открытие трудового семестра',
              text: 'Торжественный старт сезона, напутствия участникам, знакомство с планами и распределение команд.',
            ),
            const _TimelineRow(
              date: 'Декабрь',
              title: 'Закрытие трудового семестра',
              text: 'Подведение итогов и награждение лучших бойцов, командиров и комиссаров на городском, областном и республиканском уровнях.',
            ),
            const SizedBox(height: 20),
            SurfaceCard(
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DocumentsScreen())),
              padding: const EdgeInsets.all(16),
              radius: 20,
              shadow: false,
              color: p.surfaceSoft,
              child: Row(
                children: <Widget>[
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(color: p.greenSoft, borderRadius: BorderRadius.circular(13)),
                    child: Icon(Icons.menu_book_outlined, size: 21, color: p.brightness == Brightness.light ? p.primary : p.accent),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text('Как организованы студотряды', style: AppText.title(p).copyWith(fontSize: 15)),
                        const SizedBox(height: 2),
                        Text('Указ № 58, Инструкция № 60 и другие документы', style: AppText.small(p).copyWith(fontSize: 12.5)),
                      ],
                    ),
                  ),
                  Icon(Icons.chevron_right_rounded, color: p.muted),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GalleryTile extends StatelessWidget {
  const _GalleryTile({required this.item, required this.index});

  final GalleryItem item;
  final int index;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final caption = <String>[item.kind, item.school, item.city].where((part) => part.isNotEmpty).join(' · ');
    return SurfaceCard(
      padding: const EdgeInsets.all(8),
      radius: 20,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Expanded(
            child: GestureDetector(
              onTap: () => showImageLightbox(
                context,
                url: item.image,
                title: '${item.kind} «${item.name}»',
                caption: [item.school, item.city].where((part) => part.isNotEmpty).join(' · '),
              ),
              child: RemoteImage(
                url: item.image,
                width: double.infinity,
                radius: 14,
                semanticLabel: '${item.kind} ${item.name}',
              ),
            ),
          ),
          const SizedBox(height: 9),
          Text(
            '«${item.name}»',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppText.title(p).copyWith(fontSize: 14.5),
          ),
          const SizedBox(height: 2),
          Text(
            caption,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppText.small(p).copyWith(fontSize: 11, height: 1.35),
          ),
        ],
      ),
    );
  }
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({required this.date, required this.title, required this.text});

  final String date;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: SurfaceCard(
        padding: const EdgeInsets.all(16),
        radius: 20,
        shadow: false,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: p.greenSoft,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: p.accent.withValues(alpha: 0.22)),
              ),
              child: Text(
                date.toUpperCase(),
                style: AppText.eyebrow(p).copyWith(fontSize: 10, letterSpacing: 0.7, color: isLight ? p.primary : p.accent),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(title, style: AppText.title(p).copyWith(fontSize: 15.5)),
                  const SizedBox(height: 5),
                  Text(text, style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
