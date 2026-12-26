import 'package:material_ui/material_ui.dart';

import '../responsive.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'about_screen.dart';
import 'activity_screen.dart';
import 'documents_screen.dart';
import 'my_applications_screen.dart';
import 'news_screen.dart';
import 'rights_screen.dart';
import 'submit_screen.dart';

/// Вкладка «Ещё»: все разделы сайта, тема оформления и состояние данных.
class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  void _push(BuildContext context, Widget screen) {
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: state.refresh,
        edgeOffset: 8,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: context.pagePadding(top: 8, bottom: 28, maxWidth: 1000),
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text('Ещё', style: AppText.h1Small(p).copyWith(fontSize: context.fluidSize(26, 34))),
                      const SizedBox(height: 3),
                      Text('Разделы сайта, настройки и данные', style: AppText.small(p).copyWith(fontSize: 13)),
                    ],
                  ),
                ),
                const BrandRow(logoSize: 36, showTagline: false),
              ],
            ),
            const SizedBox(height: 18),
            _Group(
              title: 'Полезно знать',
              children: <Widget>[
                _MenuTile(
                  icon: Icons.verified_user_outlined,
                  title: 'Преимущества студотряда',
                  subtitle: 'Зарплата, льготы, гарантии и права участников',
                  onTap: () => _push(context, const RightsScreen()),
                ),
                _MenuTile(
                  icon: Icons.photo_library_outlined,
                  title: 'Деятельность и фотогалерея',
                  subtitle: 'Отряды в деле и календарь трудового семестра',
                  onTap: () => _push(context, const ActivityScreen()),
                ),
                _MenuTile(
                  icon: Icons.menu_book_outlined,
                  title: 'Нормативная база',
                  subtitle: 'Указы, постановления и ссылки на законы',
                  onTap: () => _push(context, const DocumentsScreen()),
                ),
                _MenuTile(
                  icon: Icons.family_restroom_outlined,
                  title: 'Родителям',
                  subtitle: 'Согласие, гарантии по ТК РБ и куда обращаться',
                  onTap: () => _push(context, const ParentsScreen()),
                ),
                _MenuTile(
                  icon: Icons.newspaper_outlined,
                  title: 'Новости',
                  subtitle: 'Публикации из открытых источников',
                  onTap: () => _push(context, const NewsScreen()),
                ),
              ],
            ),
            const SizedBox(height: 16),
            _Group(
              title: 'Твои дела',
              children: <Widget>[
                _MenuTile(
                  icon: Icons.bookmark_border_rounded,
                  title: 'Мои отклики',
                  subtitle: state.applicationsCount == 0 ? 'Сохранённые предложения появятся здесь' : 'Сохранено предложений: ${state.applicationsCount}',
                  badge: state.applicationsCount > 0 ? '${state.applicationsCount}' : null,
                  onTap: () => _push(context, const MyApplicationsScreen()),
                ),
              ],
            ),
            const SizedBox(height: 16),
            _Group(
              title: 'Организациям и партнёрам',
              children: <Widget>[
                _MenuTile(
                  icon: Icons.add_business_outlined,
                  title: 'Предложить возможность',
                  subtitle: 'Вакансия, стажировка, отряд или волонтёрская инициатива',
                  onTap: () => _push(context, const SubmitScreen()),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Text('Оформление', style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w800, color: p.ink)),
            const SizedBox(height: 10),
            SurfaceCard(
              padding: const EdgeInsets.all(14),
              radius: 20,
              shadow: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text('Тема приложения', style: AppText.title(p).copyWith(fontSize: 15)),
                  const SizedBox(height: 4),
                  Text('Выбери светлую, тёмную или как в системе.', style: AppText.small(p).copyWith(fontSize: 12.5)),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: SegmentedButton<ThemeMode>(
                      showSelectedIcon: false,
                      segments: const <ButtonSegment<ThemeMode>>[
                        ButtonSegment<ThemeMode>(value: ThemeMode.system, label: Text('Система'), icon: Icon(Icons.brightness_auto_rounded, size: 17)),
                        ButtonSegment<ThemeMode>(value: ThemeMode.light, label: Text('Светлая'), icon: Icon(Icons.light_mode_outlined, size: 17)),
                        ButtonSegment<ThemeMode>(value: ThemeMode.dark, label: Text('Тёмная'), icon: Icon(Icons.dark_mode_outlined, size: 17)),
                      ],
                      selected: <ThemeMode>{state.themeMode},
                      onSelectionChanged: (selection) {
                        if (selection.isNotEmpty) state.setThemeMode(selection.first);
                      },
                      style: ButtonStyle(
                        visualDensity: VisualDensity.compact,
                        padding: WidgetStateProperty.all(const EdgeInsets.symmetric(horizontal: 6, vertical: 8)),
                        textStyle: WidgetStateProperty.all(AppText.label(p).copyWith(fontSize: 12, fontWeight: FontWeight.w700)),
                        backgroundColor: WidgetStateProperty.resolveWith(
                          (states) => states.contains(WidgetState.selected) ? p.primary : p.surface,
                        ),
                        foregroundColor: WidgetStateProperty.resolveWith(
                          (states) => states.contains(WidgetState.selected) ? p.onPrimary : p.inkSoft,
                        ),
                        side: WidgetStateProperty.all(BorderSide(color: p.line)),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Text('Данные и связь', style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w800, color: p.ink)),
            const SizedBox(height: 10),
            SurfaceCard(
              padding: const EdgeInsets.all(16),
              radius: 20,
              shadow: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: state.syncError == null ? p.greenSoft : p.goldSoft,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(
                          state.syncError == null ? Icons.cloud_done_outlined : Icons.cloud_off_rounded,
                          size: 20,
                          color: state.syncError == null ? accentFg : p.goldText,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              state.syncError == null ? 'Связь с сайтом настроена' : 'Нет связи с сайтом',
                              style: AppText.title(p).copyWith(fontSize: 15),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              state.syncError == null
                                  ? (state.fromCache ? 'Показаны сохранённые данные · обновлено ${state.lastSyncLabel}' : 'Данные обновлены ${state.lastSyncLabel}')
                                  : 'Показаны сохранённые данные · обновлено ${state.lastSyncLabel}',
                              style: AppText.small(p).copyWith(fontSize: 12, height: 1.35),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: state.refreshing ? null : state.refresh,
                      style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
                      icon: state.refreshing
                          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
                          : const Icon(Icons.refresh_rounded, size: 19),
                      label: Text(state.refreshing ? 'Обновляем…' : 'Обновить данные с сайта'),
                    ),
                  ),
                  if (state.syncError != null) ...<Widget>[
                    const SizedBox(height: 12),
                    NoticeBanner(
                      title: 'Подробности',
                      text: state.syncError!,
                      tone: NoticeTone.warning,
                      icon: Icons.info_outline_rounded,
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
            SurfaceCard(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              radius: 20,
              shadow: false,
              child: ListTile(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                leading: const AppLogo(size: 40),
                title: const Text('О приложении'),
                subtitle: Text('ПРОСТАРТ · версия ${AboutScreen.appVersion}'),
                trailing: Icon(Icons.chevron_right_rounded, color: p.muted),
                onTap: () => _push(context, const AboutScreen()),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              '© ПРОСТАРТ · Концепция-прототип проекта «ПРОСТАРТ». Не является официальным сервисом БРСМ.',
              textAlign: TextAlign.center,
              style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.4),
            ),
          ],
        ),
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.only(left: 4, bottom: 8),
          child: Text(title, style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w800, color: p.ink)),
        ),
        SurfaceCard(
          padding: const EdgeInsets.all(6),
          radius: 22,
          shadow: false,
          child: Column(
            children: <Widget>[
              for (var i = 0; i < children.length; i++) ...<Widget>[
                if (i > 0) Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Divider(color: p.line, height: 1)),
                children[i],
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({required this.icon, required this.title, required this.subtitle, required this.onTap, this.badge});

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final String? badge;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final accentFg = p.brightness == Brightness.light ? p.primary : p.accent;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 11, 8, 11),
        child: Row(
          children: <Widget>[
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(color: p.greenSoft, borderRadius: BorderRadius.circular(13)),
              child: Icon(icon, size: 21, color: accentFg),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(title, style: AppText.title(p).copyWith(fontSize: 15.5)),
                  const SizedBox(height: 2),
                  Text(subtitle, style: AppText.small(p).copyWith(fontSize: 12, height: 1.35)),
                ],
              ),
            ),
            if (badge != null) ...<Widget>[
              const SizedBox(width: 8),
              Container(
                constraints: const BoxConstraints(minWidth: 22),
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: const Color(0xFFCD2027), borderRadius: BorderRadius.circular(999)),
                child: Text(
                  badge!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontFamily: AppText.body, fontSize: 11.5, height: 1.3, fontWeight: FontWeight.w800, color: Colors.white),
                ),
              ),
            ],
            const SizedBox(width: 4),
            Icon(Icons.chevron_right_rounded, color: p.muted),
          ],
        ),
      ),
    );
  }
}
