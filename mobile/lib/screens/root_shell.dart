import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import '../widgets/common.dart';
import 'detachments_screen.dart';
import 'home_screen.dart';
import 'jobs_screen.dart';
import 'more_screen.dart';
import 'volunteer_screen.dart';

/// Корневой каркас с нижней навигацией. Вкладки сохраняют своё состояние (IndexedStack).
class RootShell extends StatelessWidget {
  const RootShell({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    return Scaffold(
      body: IndexedStack(
        index: state.tabIndex,
        children: const <Widget>[
          HomeScreen(),
          JobsScreen(),
          DetachmentsScreen(),
          VolunteerScreen(),
          MoreScreen(),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: p.surface,
          border: Border(top: BorderSide(color: p.line)),
          boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 18, offset: const Offset(0, -4))],
        ),
        child: NavigationBar(
          selectedIndex: state.tabIndex,
          onDestinationSelected: state.setTabIndex,
          destinations: const <NavigationDestination>[
            NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home_rounded),
              label: 'Главная',
            ),
            NavigationDestination(
              icon: Icon(Icons.work_outline_rounded),
              selectedIcon: Icon(Icons.work_rounded),
              label: 'Вакансии',
            ),
            NavigationDestination(
              icon: Icon(Icons.groups_outlined),
              selectedIcon: Icon(Icons.groups_rounded),
              label: 'Отряды',
            ),
            NavigationDestination(
              icon: Icon(Icons.volunteer_activism_outlined),
              selectedIcon: Icon(Icons.volunteer_activism_rounded),
              label: 'Волонтёры',
            ),
            NavigationDestination(
              icon: Icon(Icons.grid_view_outlined),
              selectedIcon: Icon(Icons.grid_view_rounded),
              label: 'Ещё',
            ),
          ],
        ),
      ),
    );
  }
}
