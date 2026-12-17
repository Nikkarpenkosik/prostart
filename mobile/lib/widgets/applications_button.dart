import 'package:material_ui/material_ui.dart';

import '../screens/my_applications_screen.dart';
import '../theme.dart';
import 'common.dart';

/// Кнопка «Мои отклики» со счётчиком сохранённых предложений.
class ApplicationsIconButton extends StatelessWidget {
  const ApplicationsIconButton({super.key, this.color, this.tooltip = 'Мои отклики'});

  final Color? color;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final count = state.applicationsCount;
    return IconButton(
      tooltip: tooltip,
      onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const MyApplicationsScreen())),
      icon: Badge.count(
        count: count,
        isLabelVisible: count > 0,
        backgroundColor: const Color(0xFFCD2027),
        textColor: Colors.white,
        child: Icon(Icons.bookmark_border_rounded, color: color ?? p.ink),
      ),
    );
  }
}
