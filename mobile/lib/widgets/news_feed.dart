import 'package:material_ui/material_ui.dart';

import '../logic.dart';
import '../theme.dart';
import 'common.dart';

/// Лента «В фокусе»: материалы сайта и публикации из открытых источников.
class NewsFeedSection extends StatefulWidget {
  const NewsFeedSection({
    super.key,
    required this.entries,
    required this.onOpen,
    this.showHeader = true,
    this.maxVisible,
  });

  final List<NewsFeedEntry> entries;
  final void Function(NewsFeedEntry entry) onOpen;
  final bool showHeader;
  final int? maxVisible;

  @override
  State<NewsFeedSection> createState() => _NewsFeedSectionState();
}

class _NewsFeedSectionState extends State<NewsFeedSection> {
  String _filter = 'all';

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final filtered = widget.entries.where((entry) {
      if (_filter == 'site') return entry.kind == NewsKind.site;
      if (_filter == 'news') return entry.kind == NewsKind.news;
      return true;
    }).toList(growable: false);
    final visible = widget.maxVisible == null ? filtered : filtered.take(widget.maxVisible!).toList(growable: false);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (widget.showHeader) ...<Widget>[
          const SectionHeader(eyebrow: 'Добрые новости', title: 'В фокусе'),
          const SizedBox(height: 6),
          Text(
            'Материалы сайта и проверенные публикации со ссылками на источники.',
            style: AppText.bodyText(p).copyWith(fontSize: 13.5),
          ),
          const SizedBox(height: 14),
        ],
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            _FilterChip(label: 'Все', selected: _filter == 'all', onTap: () => setState(() => _filter = 'all')),
            _FilterChip(label: 'На сайте', selected: _filter == 'site', onTap: () => setState(() => _filter = 'site')),
            _FilterChip(label: 'Новости', selected: _filter == 'news', onTap: () => setState(() => _filter = 'news')),
          ],
        ),
        const SizedBox(height: 14),
        if (visible.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 14),
            child: Text('В этой подборке пока ничего нет.', style: AppText.bodyText(p)),
          )
        else
          for (final entry in visible)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: NewsFeedCard(entry: entry, onTap: () => widget.onOpen(entry)),
            ),
      ],
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      labelStyle: AppText.label(p).copyWith(
        fontSize: 12.5,
        fontWeight: FontWeight.w700,
        color: selected ? p.onPrimary : p.inkSoft,
      ),
      selectedColor: p.primary,
      backgroundColor: p.surface,
      side: BorderSide(color: selected ? p.primary : p.line),
      showCheckmark: false,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
    );
  }
}

class NewsFeedCard extends StatelessWidget {
  const NewsFeedCard({super.key, required this.entry, required this.onTap});

  final NewsFeedEntry entry;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isExternal = entry.kind == NewsKind.news;
    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(15),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Pill(
                    entry.sourceName,
                    background: isExternal ? p.surfaceSoft : p.greenSoft,
                    foreground: isExternal ? p.inkSoft : (p.brightness == Brightness.light ? p.primary : p.accent),
                  ),
                ),
              ),
              if (entry.dateLabel.isNotEmpty) ...<Widget>[
                const SizedBox(width: 8),
                Text(entry.dateLabel, style: AppText.small(p).copyWith(fontSize: 12)),
              ],
            ],
          ),
          const SizedBox(height: 10),
          Text(entry.title, style: AppText.title(p).copyWith(fontSize: 16.5)),
          if (entry.summary.isNotEmpty) ...<Widget>[
            const SizedBox(height: 6),
            Text(entry.summary, style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.45)),
          ],
          const SizedBox(height: 10),
          Row(
            children: <Widget>[
              const Spacer(),
              Icon(isExternal ? Icons.north_east_rounded : Icons.arrow_forward_rounded, size: 15, color: p.accent),
              const SizedBox(width: 4),
              Text(
                isExternal ? 'Открыть источник' : 'Смотреть раздел',
                style: AppText.label(p).copyWith(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: p.brightness == Brightness.light ? p.primary : p.accent,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
