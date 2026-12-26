import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

/// Контрольные точки адаптивной вёрстки приложения.
///
/// Телефон — компактная одноколоночная база, планшет — двухколоночные сетки,
/// широкий экран — ограниченная по ширине рабочая область и боковая навигация.
class AppBreakpoints {
  const AppBreakpoints._();

  static const double compact = 600;
  static const double rail = 900;
  static const double expanded = 1000;
  static const double wide = 1280;
}

/// Единые отступы, максимальные ширины и плавная типографика.
class AppLayout {
  const AppLayout._();

  /// Максимальная ширина контентной колонки, как `--max-width` на сайте.
  static const double maxContentWidth = 1220;

  /// Узкая колонка для форм, статей и экранов с длинным текстом.
  static const double maxArticleWidth = 860;

  static double gutter(double width) {
    if (width < 360) return 12;
    if (width < AppBreakpoints.compact) return 14;
    if (width < AppBreakpoints.expanded) return 20;
    return 28;
  }

  /// Боковой отступ, центрирующий колонку не шире [maxWidth].
  static double side(double width, {double maxWidth = maxContentWidth}) {
    final base = gutter(width);
    if (width <= maxWidth) return base;
    return math.max(base, (width - maxWidth) / 2);
  }

  /// Линейная интерполяция размера между узким и широким экраном.
  static double fluid(
    double width,
    double min,
    double max, {
    double minWidth = 320,
    double maxWidth = 1200,
  }) {
    if (width <= minWidth) return min;
    if (width >= maxWidth) return max;
    final t = (width - minWidth) / (maxWidth - minWidth);
    return min + (max - min) * t;
  }

  /// Число колонок для сетки на текущей ширине.
  static int columns(
    double width, {
    int compact = 1,
    int medium = 2,
    int expanded = 3,
    int wide = 4,
  }) {
    if (width >= 1200) return wide;
    if (width >= AppBreakpoints.expanded) return expanded;
    if (width >= AppBreakpoints.compact) return medium;
    return compact;
  }
}

extension ResponsiveContext on BuildContext {
  double get layoutWidth => MediaQuery.sizeOf(this).width;

  bool get isCompactLayout => layoutWidth < AppBreakpoints.compact;

  bool get isExpandedLayout => layoutWidth >= AppBreakpoints.expanded;

  double get pageSide => AppLayout.side(layoutWidth);

  double get pageGutter => AppLayout.gutter(layoutWidth);

  EdgeInsets pagePadding({
    double top = 0,
    double bottom = 0,
    double maxWidth = AppLayout.maxContentWidth,
  }) => EdgeInsets.fromLTRB(
    AppLayout.side(layoutWidth, maxWidth: maxWidth),
    top,
    AppLayout.side(layoutWidth, maxWidth: maxWidth),
    bottom,
  );

  double fluidSize(double min, double max) =>
      AppLayout.fluid(layoutWidth, min, max);

  int responsiveColumns({
    int compact = 1,
    int medium = 2,
    int expanded = 3,
    int wide = 4,
  }) => AppLayout.columns(
    layoutWidth,
    compact: compact,
    medium: medium,
    expanded: expanded,
    wide: wide,
  );
}

/// Список с центрированной колонкой и адаптивными боковыми отступами.
class ResponsiveListView extends StatelessWidget {
  const ResponsiveListView({
    super.key,
    required this.children,
    this.top = 8,
    this.bottom = 28,
    this.physics,
    this.maxWidth = AppLayout.maxContentWidth,
    this.padding,
  });

  final List<Widget> children;
  final double top;
  final double bottom;
  final ScrollPhysics? physics;
  final double maxWidth;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) {
    final side = AppLayout.side(context.layoutWidth, maxWidth: maxWidth);
    return ListView(
      physics: physics,
      padding: padding ?? EdgeInsets.fromLTRB(side, top, side, bottom),
      children: children,
    );
  }
}

/// Центрированный контейнер для панелей, шапок и нижних шторок на широких экранах.
class ResponsiveMaxWidth extends StatelessWidget {
  const ResponsiveMaxWidth({
    super.key,
    required this.child,
    this.maxWidth = AppLayout.maxContentWidth,
    this.top = 0,
    this.bottom = 0,
  });

  final Widget child;
  final double maxWidth;
  final double top;
  final double bottom;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final side = AppLayout.side(constraints.maxWidth, maxWidth: maxWidth);
        return Padding(
          padding: EdgeInsets.fromLTRB(side, top, side, bottom),
          child: child,
        );
      },
    );
  }
}
