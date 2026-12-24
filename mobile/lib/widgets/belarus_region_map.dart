import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../logic.dart';
import '../region_geometry.dart';
import '../theme.dart';
import 'common.dart';

const List<Color> _lightMapFills = <Color>[
  Color(0xFFEDF1EA),
  Color(0xFFDBE8DC),
  Color(0xFFBCD6C0),
  Color(0xFF8DB99A),
  Color(0xFF2F7651),
];

const List<Color> _darkMapFills = <Color>[
  Color(0xFF26342B),
  Color(0xFF2B4032),
  Color(0xFF31503D),
  Color(0xFF3A634E),
  Color(0xFF3F7C5D),
];

int _regionLevel(int count, int max) {
  if (count <= 0) return 0;
  if (max <= 1) return 4;
  final share = count / max;
  if (share >= 0.7) return 4;
  if (share >= 0.4) return 3;
  if (share >= 0.2) return 2;
  return 1;
}

int _drawRank(RegionGeometry region) {
  if (region.isCity) return 2;
  if (region.key == 'minsk-region') return 1;
  return 0;
}

/// Карточка «Выбери регион» с нативной картой Беларуси и списком областей.
/// Повторяет блок поиска работы на сайте, но адаптирована под касания на телефоне.
class RegionPickerCard extends StatelessWidget {
  const RegionPickerCard({
    super.key,
    required this.selected,
    required this.counts,
    required this.visibleCount,
    required this.onSelected,
  });

  final String selected;
  final Map<String, int> counts;
  final int visibleCount;
  final ValueChanged<String> onSelected;

  RegionGeometry? get _activeRegion {
    for (final region in kBelarusRegions) {
      if (region.key == selected) return region;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accent = isLight ? p.primary : p.accent;
    final total = counts.values.fold<int>(0, (sum, value) => sum + value);
    final active = _activeRegion;
    final status = active == null
        ? 'Показаны вакансии всех регионов — ${pluralVacancies(visibleCount)}.'
        : '${active.name}: ${pluralVacancies(visibleCount)}.';

    return Container(
      key: const Key('region-map-card'),
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 12),
      decoration: BoxDecoration(
        color: p.surface.withValues(alpha: 0.97),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: p.primary.withValues(alpha: isLight ? 0.25 : 0.4),
        ),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: p.shadow,
            blurRadius: 34,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Eyebrow('Беларусь на карте', color: accent),
          const SizedBox(height: 6),
          Text(
            'Выбери регион',
            style: AppText.h3(p).copyWith(fontSize: 20, letterSpacing: -0.4),
          ),
          const SizedBox(height: 4),
          Text(
            'Нажми на область или Минск — покажем вакансии этого региона.',
            style: AppText.small(p)
                .copyWith(fontSize: 12, height: 1.4, color: p.inkSoft),
          ),
          const SizedBox(height: 6),
          BelarusRegionMap(
            selected: selected,
            counts: counts,
            onSelected: (key) => onSelected(key == selected ? '' : key),
          ),
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            clipBehavior: Clip.none,
            child: Row(
              children: <Widget>[
                _RegionChip(
                  key: const Key('region-chip-all'),
                  label: 'Вся Беларусь',
                  count: total,
                  selected: selected.isEmpty,
                  onTap: () => onSelected(''),
                ),
                for (final region in kBelarusRegions)
                  Padding(
                    padding: const EdgeInsets.only(left: 6),
                    child: _RegionChip(
                      key: ValueKey<String>('region-chip-${region.key}'),
                      label: region.isCity ? 'г. Минск' : region.short,
                      count: counts[region.key] ?? 0,
                      selected: selected == region.key,
                      onTap: () =>
                          onSelected(region.key == selected ? '' : region.key),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 9),
          Text(
            status,
            style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.35),
          ),
          const SizedBox(height: 8),
          Row(
            children: <Widget>[
              for (final fill
                  in (isLight ? _lightMapFills : _darkMapFills).skip(1))
                Container(
                  width: 12,
                  height: 8,
                  margin: const EdgeInsets.only(right: 3),
                  decoration: BoxDecoration(
                    color: fill,
                    borderRadius: BorderRadius.circular(2),
                    border: Border.all(
                      color: p.primary.withValues(alpha: 0.14),
                    ),
                  ),
                ),
              const SizedBox(width: 3),
              Expanded(
                child: Text(
                  'цвет области — количество вакансий',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.small(p)
                      .copyWith(fontSize: 10.5, color: p.muted),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                'Контуры: geoBoundaries',
                style: AppText.small(p).copyWith(fontSize: 9.5, color: p.muted),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _RegionChip extends StatelessWidget {
  const _RegionChip({
    super.key,
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final active = isLight ? p.primary : p.accent;
    final activeFg = isLight ? p.onPrimary : const Color(0xFF0D2415);
    final foreground = selected ? activeFg : p.ink;
    final countFg = selected ? activeFg : (isLight ? p.primary : p.accent);
    return Material(
      color: selected ? active : p.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: BorderSide(color: selected ? active : p.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 38),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 7, 7, 7),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  label,
                  style: TextStyle(
                    fontFamily: AppText.body,
                    fontSize: 12,
                    height: 1.2,
                    fontWeight: FontWeight.w700,
                    color: foreground,
                  ),
                ),
                const SizedBox(width: 7),
                Container(
                  constraints: const BoxConstraints(minWidth: 23),
                  height: 21,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: selected
                        ? activeFg.withValues(alpha: 0.2)
                        : p.surfaceSoft,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '$count',
                    style: TextStyle(
                      fontFamily: AppText.body,
                      fontSize: 10.5,
                      height: 1.1,
                      fontWeight: FontWeight.w800,
                      color: countFg,
                    ),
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

/// Интерактивная карта Беларуси: касание по области или Минску выбирает регион.
/// Для экранных дикторов дублируется списком чипов над картой.
class BelarusRegionMap extends StatefulWidget {
  const BelarusRegionMap({
    super.key,
    required this.selected,
    required this.counts,
    required this.onSelected,
  });

  final String selected;
  final Map<String, int> counts;
  final ValueChanged<String> onSelected;

  @override
  State<BelarusRegionMap> createState() => _BelarusRegionMapState();
}

class _BelarusRegionMapState extends State<BelarusRegionMap> {
  late final List<RegionGeometry> _ordered;
  late final Map<String, Path> _paths;

  @override
  void initState() {
    super.initState();
    _ordered = List<RegionGeometry>.of(kBelarusRegions)
      ..sort((a, b) => _drawRank(a).compareTo(_drawRank(b)));
    _paths = <String, Path>{
      for (final region in _ordered)
        if (!region.isCity) region.key: _buildPath(region),
    };
  }

  Path _buildPath(RegionGeometry region) {
    final path = Path()..fillType = PathFillType.evenOdd;
    for (final ring in region.rings) {
      if (ring.isEmpty) continue;
      path.moveTo(ring.first.dx, ring.first.dy);
      for (final point in ring.skip(1)) {
        path.lineTo(point.dx, point.dy);
      }
      path.close();
    }
    return path;
  }

  RegionGeometry? _hitTest(Offset point) {
    for (final region in _ordered) {
      if (!region.isCity) continue;
      final center = region.point!;
      if ((point - center).distance <= 46) return region;
      final left = region.labelAtEnd
          ? region.label.dx - 86
          : region.label.dx - 40;
      final right = region.labelAtEnd
          ? region.label.dx + 24
          : region.label.dx + 86;
      final labelBox = Rect.fromLTRB(
        left,
        region.label.dy - 26,
        right,
        region.label.dy + 38,
      );
      if (labelBox.contains(point)) return region;
    }
    for (final region in _ordered.reversed) {
      if (region.isCity) continue;
      if (_paths[region.key]?.contains(point) ?? false) return region;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return AspectRatio(
      aspectRatio: 640 / 560,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final scale = constraints.maxWidth / 640;
          return GestureDetector(
            key: const Key('belarus-region-map'),
            behavior: HitTestBehavior.opaque,
            onTapUp: (details) {
              final region = _hitTest(details.localPosition / scale);
              if (region != null) widget.onSelected(region.key);
            },
            child: ExcludeSemantics(
              child: SizedBox.expand(
                child: CustomPaint(
                  painter: _BelarusMapPainter(
                    regions: _ordered,
                    paths: _paths,
                    selected: widget.selected,
                    counts: widget.counts,
                    palette: p,
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _BelarusMapPainter extends CustomPainter {
  _BelarusMapPainter({
    required this.regions,
    required this.paths,
    required this.selected,
    required this.counts,
    required this.palette,
  });

  final List<RegionGeometry> regions;
  final Map<String, Path> paths;
  final String selected;
  final Map<String, int> counts;
  final AppPalette palette;

  static const double _mapWidth = 640;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / _mapWidth;
    if (scale <= 0) return;
    canvas.save();
    canvas.scale(scale);
    final isDark = palette.brightness == Brightness.dark;
    final fills = isDark ? _darkMapFills : _lightMapFills;
    final maxCount = counts.values.fold<int>(
      0,
      (max, value) => math.max(max, value),
    );
    final haloColor = isDark
        ? const Color(0xE61D241E)
        : const Color(0xEBFFFEF8);
    final normalLabel = isDark
        ? const Color(0xFFEEF4EF)
        : const Color(0xFF183C29);
    final normalCount = isDark ? palette.accent : palette.primary;

    for (final region in regions) {
      final count = counts[region.key] ?? 0;
      final level = _regionLevel(count, maxCount);
      final isSelected = region.key == selected;
      if (region.isCity) {
        final center = region.point!;
        final fill = isSelected
            ? (isDark ? const Color(0xFFF0C23E) : const Color(0xFF144D31))
            : fills[level];
        final stroke = isSelected
            ? (isDark ? Colors.white : const Color(0xFFF0C23E))
            : (isDark ? const Color(0xFF1D241E) : const Color(0xFFFFFEF8));
        canvas.drawCircle(
          center,
          10.5,
          Paint()
            ..color = fill
            ..style = PaintingStyle.fill,
        );
        canvas.drawCircle(
          center,
          10.5,
          Paint()
            ..color = stroke
            ..style = PaintingStyle.stroke
            ..strokeWidth = isSelected ? 3.0 : 2.6,
        );
        _drawRegionLabel(
          canvas,
          region,
          count,
          nameColor: normalLabel,
          countColor: normalCount,
          halo: haloColor,
          nameTop: region.label.dy - 22,
          countTop: region.label.dy + 1,
        );
        continue;
      }

      final path = paths[region.key];
      if (path == null) continue;
      final fill = isSelected
          ? (isDark ? const Color(0xFFF0C23E) : const Color(0xFF144D31))
          : fills[level];
      final stroke = isSelected
          ? (isDark ? Colors.white : const Color(0xFFF0C23E))
          : (isDark ? const Color(0xFF1D241E) : const Color(0xFFFFFEF8));
      canvas.drawPath(
        path,
        Paint()
          ..color = fill
          ..style = PaintingStyle.fill,
      );
      canvas.drawPath(
        path,
        Paint()
          ..color = stroke
          ..style = PaintingStyle.stroke
          ..strokeWidth = isSelected ? 2.8 : 2.1
          ..strokeJoin = StrokeJoin.round,
      );
      final darkText = isSelected || level == 4;
      final Color labelColor;
      if (isSelected) {
        labelColor = isDark ? const Color(0xFF1D241E) : Colors.white;
      } else if (level == 4) {
        labelColor = Colors.white;
      } else {
        labelColor = normalLabel;
      }
      _drawRegionLabel(
        canvas,
        region,
        count,
        nameColor: labelColor,
        countColor: labelColor,
        halo: darkText ? null : haloColor,
        nameTop: region.label.dy - 16,
        countTop: region.label.dy + 7,
      );
    }
    canvas.restore();
  }

  void _drawRegionLabel(
    Canvas canvas,
    RegionGeometry region,
    int count, {
    required Color nameColor,
    required Color countColor,
    required Color? halo,
    required double nameTop,
    required double countTop,
  }) {
    _drawText(
      canvas,
      region.short,
      x: region.label.dx,
      top: nameTop,
      fontSize: 17,
      fontWeight: FontWeight.w800,
      color: nameColor,
      halo: halo,
      alignEnd: region.isCity && region.labelAtEnd,
    );
    _drawText(
      canvas,
      '$count',
      x: region.label.dx,
      top: countTop,
      fontSize: 21,
      fontWeight: FontWeight.w900,
      color: countColor,
      halo: halo,
      alignEnd: region.isCity && region.labelAtEnd,
    );
  }

  void _drawText(
    Canvas canvas,
    String text, {
    required double x,
    required double top,
    required double fontSize,
    required FontWeight fontWeight,
    required Color color,
    required Color? halo,
    required bool alignEnd,
  }) {
    final base = TextStyle(
      fontFamily: AppText.body,
      fontSize: fontSize,
      height: 1.0,
      fontWeight: fontWeight,
      letterSpacing: -0.1,
    );
    final fill = TextPainter(
      text: TextSpan(
        text: text,
        style: base.copyWith(color: color),
      ),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout();
    final left = alignEnd ? x - fill.width : x - fill.width / 2;
    final position = Offset(left, top);
    if (halo != null) {
      final stroke = TextPainter(
        text: TextSpan(
          text: text,
          style: base.copyWith(
            foreground: Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 3.4
              ..strokeJoin = StrokeJoin.round
              ..color = halo,
          ),
        ),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout();
      stroke.paint(canvas, position);
    }
    fill.paint(canvas, position);
  }

  @override
  bool shouldRepaint(covariant _BelarusMapPainter oldDelegate) =>
      oldDelegate.selected != selected ||
      oldDelegate.palette != palette ||
      oldDelegate.counts.toString() != counts.toString() ||
      oldDelegate.regions != regions;
}
