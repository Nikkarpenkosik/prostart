import 'package:material_ui/material_ui.dart';

import '../responsive.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'detachments_screen.dart';
import 'home_screen.dart';
import 'jobs_screen.dart';
import 'more_screen.dart';
import 'volunteer_screen.dart';

/// Корневой каркас: на телефоне — нижняя навигация, на планшете и широком экране —
/// боковая панель NavigationRail с сохранением состояния вкладок (IndexedStack).
class RootShell extends StatelessWidget {
  const RootShell({super.key});

  static const List<({IconData icon, IconData selectedIcon, String label})>
  _destinations = <({IconData icon, IconData selectedIcon, String label})>[
    (
      icon: Icons.home_outlined,
      selectedIcon: Icons.home_rounded,
      label: 'Главная',
    ),
    (
      icon: Icons.work_outline_rounded,
      selectedIcon: Icons.work_rounded,
      label: 'Вакансии',
    ),
    (
      icon: Icons.groups_outlined,
      selectedIcon: Icons.groups_rounded,
      label: 'Отряды',
    ),
    (
      icon: Icons.volunteer_activism_outlined,
      selectedIcon: Icons.volunteer_activism_rounded,
      label: 'Волонтёры',
    ),
    (
      icon: Icons.grid_view_outlined,
      selectedIcon: Icons.grid_view_rounded,
      label: 'Ещё',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        final useRail = width >= AppBreakpoints.rail;
        final extended = width >= AppBreakpoints.wide;
        final railWidth = extended ? 220.0 : 84.0;
        final pages = IndexedStack(
          index: state.tabIndex,
          children: const <Widget>[
            HomeScreen(),
            JobsScreen(),
            DetachmentsScreen(),
            VolunteerScreen(),
            MoreScreen(),
          ],
        );

        if (!useRail) {
          return Scaffold(
            body: pages,
            bottomNavigationBar: DecoratedBox(
              decoration: BoxDecoration(
                color: p.surface,
                border: Border(top: BorderSide(color: p.line)),
                boxShadow: <BoxShadow>[
                  BoxShadow(
                    color: p.shadow,
                    blurRadius: 18,
                    offset: const Offset(0, -4),
                  ),
                ],
              ),
              child: NavigationBar(
                selectedIndex: state.tabIndex,
                onDestinationSelected: state.setTabIndex,
                destinations: <NavigationDestination>[
                  for (final item in _destinations)
                    NavigationDestination(
                      icon: Icon(item.icon),
                      selectedIcon: Icon(item.selectedIcon),
                      label: item.label,
                    ),
                ],
              ),
            ),
          );
        }

        final media = MediaQuery.of(context);
        final contentWidth = (width - railWidth).clamp(0.0, width);
        // Внутренние экраны получают ширину рабочей области, а не всего экрана:
        // так центрирование и адаптивные отступы считаются от реального места.
        final content = MediaQuery(
          data: media.copyWith(size: Size(contentWidth, media.size.height)),
          child: pages,
        );

        return Scaffold(
          body: Row(
            children: <Widget>[
              DecoratedBox(
                decoration: BoxDecoration(
                  color: p.surface.withValues(alpha: isDark ? 0.96 : 0.97),
                  border: Border(right: BorderSide(color: p.line)),
                  boxShadow: <BoxShadow>[
                    BoxShadow(
                      color: p.shadow,
                      blurRadius: 22,
                      offset: const Offset(4, 0),
                    ),
                  ],
                ),
                child: SafeArea(
                  right: false,
                  child: NavigationRail(
                    key: const Key('root-navigation-rail'),
                    selectedIndex: state.tabIndex,
                    onDestinationSelected: state.setTabIndex,
                    extended: extended,
                    minWidth: 72,
                    minExtendedWidth: 220,
                    backgroundColor: Colors.transparent,
                    labelType: extended
                        ? NavigationRailLabelType.none
                        : NavigationRailLabelType.all,
                    indicatorColor: p.greenSoft,
                    selectedIconTheme: IconThemeData(
                      size: 24,
                      color: isDark ? p.accent : p.primary,
                    ),
                    unselectedIconTheme: IconThemeData(
                      size: 24,
                      color: p.muted,
                    ),
                    selectedLabelTextStyle: TextStyle(
                      fontFamily: AppText.body,
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: isDark ? p.accent : p.primary,
                    ),
                    unselectedLabelTextStyle: TextStyle(
                      fontFamily: AppText.body,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: p.muted,
                    ),
                    destinations: <NavigationRailDestination>[
                      for (final item in _destinations)
                        NavigationRailDestination(
                          icon: Icon(item.icon),
                          selectedIcon: Icon(item.selectedIcon),
                          label: Text(item.label),
                        ),
                    ],
                  ),
                ),
              ),
              Expanded(child: content),
            ],
          ),
        );
      },
    );
  }
}
