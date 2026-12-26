import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../widgets/ai_sheet.dart';
import '../widgets/common.dart';

/// Экран направления студотрядов: описание профиля и его вакансии из перечня 2026 года.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key, required this.profile});

  final DetachmentProfile profile;

  Future<void> _confirmSave(BuildContext sheetContext, AppState state, DetachmentVacancy item) async {
    final added = await state.saveApplication(
      id: item.id,
      title: item.work,
      employer: item.organization,
      city: 'Гомель',
    );
    if (!sheetContext.mounted) return;
    final messenger = ScaffoldMessenger.maybeOf(sheetContext);
    Navigator.of(sheetContext).pop();
    messenger
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(
            added ? 'Интерес к вакансии сохранён в «Мои отклики»' : 'Отклик уже сохранён в «Мои отклики»',
          ),
        ),
      );
  }

  void _openApplySheet(BuildContext context, DetachmentVacancy item) {
    final state = AppScope.read(context);
    final p = context.palette;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      constraints: const BoxConstraints(maxWidth: 640),
      builder: (sheetContext) {
        return SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Eyebrow('Отклик на вакансию'),
              const SizedBox(height: 8),
              Text(item.work, style: AppText.h2(p).copyWith(fontSize: 22)),
              const SizedBox(height: 4),
              Text(item.organization, style: AppText.bodyText(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w600, color: p.ink)),
              const SizedBox(height: 12),
              Text(
                'Чтобы подать заявку, обратись к ответственному за студенческие отряды в своём учреждении образования. Здесь можно сохранить интерес к вакансии.',
                style: AppText.bodyText(p),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: () => _confirmSave(sheetContext, state, item),
                  icon: const Icon(Icons.bookmark_add_outlined, size: 19),
                  label: const Text('Сохранить отклик'),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Отклик хранится только на этом устройстве.',
                textAlign: TextAlign.center,
                style: AppText.small(p).copyWith(fontSize: 12),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final accent = profileAccent(p, profile.accent);
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final items = state.detachmentsForProfile(profile.id);

    return Scaffold(
      appBar: AppBar(title: Text(profile.title)),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: AppLayout.maxArticleWidth),
        children: <Widget>[
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            radius: 24,
            shadow: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Container(
                      width: 54,
                      height: 54,
                      decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(17)),
                      child: Icon(profileIcon(profile.icon), size: 27, color: accent),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Eyebrow('Направление ${profile.count}', color: accent),
                          const SizedBox(height: 5),
                          Text(profile.title, style: AppText.h2(p).copyWith(fontSize: context.fluidSize(21, 30))),
                          const SizedBox(height: 4),
                          Text(profile.subtitle, style: AppText.label(p).copyWith(color: accentFg, fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(profile.description, style: AppText.bodyText(p)),
              ],
            ),
          ),
          const SizedBox(height: 20),
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: <Widget>[
              Expanded(child: Text('Вакансии направления', style: AppText.h3(p))),
              const SizedBox(width: 8),
              Pill(pluralVacancies(items.length), background: p.greenSoft, foreground: accentFg, fontSize: 12.5),
            ],
          ),
          const SizedBox(height: 12),
          if (items.isEmpty)
            const EmptyState(
              icon: Icons.groups_2_outlined,
              title: 'Набор по этому направлению пока не опубликован',
              text: 'Следи за обновлениями штаба БРСМ и колледжа.',
            )
          else
            for (final item in items)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _DetachmentVacancyCard(
                  item: item,
                  onApply: () => _openApplySheet(context, item),
                  onAskAi: () => showAiSheet(context, title: item.work, category: 'Студенческие отряды'),
                ),
              ),
          const SizedBox(height: 8),
          SurfaceCard(
            padding: const EdgeInsets.all(15),
            radius: 18,
            shadow: false,
            color: p.surfaceSoft,
            child: Text(
              'Перечень рабочих мест сформирован по документу Гомельского горисполкома на 2026 год. Возрастной допуск и точную продолжительность смены необходимо подтвердить у принимающей организации.',
              style: AppText.small(p).copyWith(fontSize: 12.5, height: 1.45),
            ),
          ),
        ],
      ),
    );
  }
}

class _DetachmentVacancyCard extends StatelessWidget {
  const _DetachmentVacancyCard({required this.item, required this.onApply, required this.onAskAi});

  final DetachmentVacancy item;
  final VoidCallback onApply;
  final VoidCallback onAskAi;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      radius: 20,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Flexible(
                child: Pill(
                  'СТУДЕНЧЕСКИЙ ОТРЯД · 2026',
                  background: p.surfaceSoft,
                  foreground: p.muted,
                  fontSize: 10,
                ),
              ),
              const SizedBox(width: 8),
              Pill(placesLabel(item.places), background: p.greenSoft, foreground: accentFg, fontSize: 11),
            ],
          ),
          const SizedBox(height: 11),
          Text(item.work, style: AppText.h3(p).copyWith(fontSize: 17.5)),
          const SizedBox(height: 4),
          Text(
            item.organization,
            style: AppText.bodyText(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w600, color: p.ink),
          ),
          const SizedBox(height: 12),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Expanded(
                  child: _MiniFact(
                    label: 'МИНИМАЛЬНЫЙ ВОЗРАСТ',
                    value: item.minimumAge.isEmpty ? 'Уточняется организацией' : item.minimumAge,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _MiniFact(
                    label: 'СРОК РАБОТЫ',
                    value: item.duration.isEmpty ? (item.period.isEmpty ? 'Уточняется организацией' : item.period) : item.duration,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  'Период: ${item.period.isEmpty ? 'уточняется' : item.period}',
                  style: AppText.small(p).copyWith(fontSize: 12.5, color: p.inkSoft, fontWeight: FontWeight.w600),
                ),
              ),
              TextButton.icon(
                onPressed: onAskAi,
                style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6), minimumSize: Size.zero, tapTargetSize: MaterialTapTargetSize.shrinkWrap),
                icon: const Icon(Icons.auto_awesome_rounded, size: 15),
                label: const Text('Спросить у ИИ', style: TextStyle(fontSize: 12.5)),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: onApply,
              style: FilledButton.styleFrom(minimumSize: const Size(double.infinity, 46)),
              icon: const Icon(Icons.send_rounded, size: 17),
              label: const Text('Откликнуться'),
            ),
          ),
        ],
      ),
    );
  }
}

class _MiniFact extends StatelessWidget {
  const _MiniFact({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          label,
          style: AppText.small(p).copyWith(fontSize: 9.5, fontWeight: FontWeight.w800, letterSpacing: 0.7, color: p.muted),
        ),
        const SizedBox(height: 3),
        Text(value, style: AppText.bodyText(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w600, color: p.ink, height: 1.4)),
      ],
    );
  }
}
