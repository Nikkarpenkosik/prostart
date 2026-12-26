import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';
import 'job_detail_screen.dart';
import 'profile_screen.dart';

/// «Мои отклики»: сохранённые на устройстве предложения и их актуальность.
class MyApplicationsScreen extends StatelessWidget {
  const MyApplicationsScreen({super.key});

  void _goToJobs(BuildContext context) {
    final state = AppScope.read(context);
    Navigator.of(context).popUntil((route) => route.isFirst);
    state.setTabIndex(1);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final items = state.applications;

    return Scaffold(
      appBar: AppBar(title: const Text('Мои отклики')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: 1000),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Твоя история',
            title: 'Мои',
            titleAccent: 'отклики',
            text: 'Здесь собраны предложения, на которые ты нажал(а) «Откликнуться» в этом приложении.',
            icon: Icons.bookmark_rounded,
          ),
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const Eyebrow('Сохранено локально'),
                    const SizedBox(height: 6),
                    Text('Твои предложения', style: AppText.h2(p).copyWith(fontSize: 21)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Pill(
                pluralApplications(items.length),
                background: p.greenSoft,
                foreground: p.brightness == Brightness.light ? p.primary : p.accent,
                fontSize: 12.5,
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (items.isEmpty)
            EmptyState(
              icon: Icons.bookmark_border_rounded,
              title: 'Пока нет откликов',
              text: 'Выбери вакансию и нажми «Откликнуться» — она появится здесь.',
              actionLabel: 'Смотреть вакансии',
              onAction: () => _goToJobs(context),
            )
          else ...<Widget>[
            NoticeBanner(
              title: 'Только на этом устройстве',
              text: 'Сохранённые отклики не отправляются на сайт и не передаются работодателям. Отклик подаётся на сайте источника или у организатора.',
            ),
            const SizedBox(height: 14),
            for (final item in items)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _ApplicationCard(
                  item: item,
                  status: state.statusOf(item),
                  onRemove: () async {
                    await state.removeApplication(item.id);
                    if (!context.mounted) return;
                    showAppSnack(context, 'Удалено из «Мои отклики»');
                  },
                  onOpen: _openItem(context, state, item),
                ),
              ),
          ],
        ],
      ),
    );
  }

  VoidCallback? _openItem(BuildContext context, AppState state, ApplicationItem item) {
    Vacancy? vacancy;
    for (final candidate in state.vacancies) {
      if (candidate.id == item.id) {
        vacancy = candidate;
        break;
      }
    }
    if (vacancy != null) {
      final target = vacancy;
      return () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => JobDetailScreen(vacancy: target)));
    }
    final profile = _profileForApplication(state, item);
    if (profile != null) {
      final target = profile;
      return () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ProfileScreen(profile: target)));
    }
    return null;
  }

  DetachmentProfile? _profileForApplication(AppState state, ApplicationItem item) {
    for (final vacancy in state.detachmentVacancies) {
      if (vacancy.id == item.id) return state.profileById(vacancy.profile);
    }
    return null;
  }
}

class _ApplicationCard extends StatelessWidget {
  const _ApplicationCard({
    required this.item,
    required this.status,
    required this.onRemove,
    required this.onOpen,
  });

  final ApplicationItem item;
  final ApplicationStatus status;
  final Future<void> Function() onRemove;
  final VoidCallback? onOpen;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final isOpen = status.tone == 'open';
    final (Color bg, Color fg) = switch (status.tone) {
      'open' => (p.greenSoft, isLight ? p.primary : p.accent),
      'removed' => (p.redSoft, p.red),
      _ => (p.goldSoft, p.goldText),
    };
    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      radius: 20,
      onTap: onOpen,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Pill(status.label, background: bg, foreground: fg, fontSize: 11.5),
                ),
              ),
              if (item.date.isNotEmpty) ...<Widget>[
                const SizedBox(width: 8),
                Text('Сохранено ${item.date}', style: AppText.small(p).copyWith(fontSize: 11.5)),
              ],
            ],
          ),
          const SizedBox(height: 11),
          Text(item.title, style: AppText.h3(p).copyWith(fontSize: 17)),
          if (item.employer.isNotEmpty) ...<Widget>[
            const SizedBox(height: 4),
            Text(
              item.employer,
              style: AppText.bodyText(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w600, color: p.ink),
            ),
          ],
          const SizedBox(height: 8),
          Row(
            children: <Widget>[
              Icon(Icons.place_outlined, size: 15, color: p.muted),
              const SizedBox(width: 3),
              Expanded(
                child: Text(item.city.isEmpty ? 'Беларусь' : item.city, style: AppText.small(p).copyWith(fontSize: 12.5)),
              ),
              TextButton.icon(
                onPressed: onRemove,
                style: TextButton.styleFrom(
                  foregroundColor: p.red,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                icon: const Icon(Icons.delete_outline_rounded, size: 17),
                label: Text('Удалить', style: AppText.label(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w700, color: p.red)),
              ),
            ],
          ),
          if (onOpen != null) ...<Widget>[
            const SizedBox(height: 8),
            Row(
              children: <Widget>[
                const Spacer(),
                Text('Открыть предложение', style: AppText.label(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w700, color: isLight ? p.primary : p.accent)),
                const SizedBox(width: 3),
                Icon(Icons.arrow_forward_rounded, size: 15, color: isLight ? p.primary : p.accent),
              ],
            ),
          ] else if (!isOpen) ...<Widget>[
            const SizedBox(height: 6),
            Text(
              'Предложение больше не публикуется в каталоге. Условия уточняй у работодателя или организатора.',
              style: AppText.small(p).copyWith(fontSize: 12, height: 1.4),
            ),
          ],
        ],
      ),
    );
  }
}
