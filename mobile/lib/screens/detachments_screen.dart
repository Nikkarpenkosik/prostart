import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';
import 'profile_screen.dart';

/// Вкладка «Отряды»: о движении, семь профилей и условия участия.
class DetachmentsScreen extends StatelessWidget {
  const DetachmentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final profiles = state.profiles;
    final total = state.detachmentPlacesTotal;
    final placesText = total > 0 ? '${state.detachmentVacancies.length} пунктов, $total рабочих мест' : '${state.detachmentVacancies.length} пунктов';
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: state.refresh,
        edgeOffset: 8,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: context.pagePadding(top: 8, bottom: 28),
          children: <Widget>[
            const SubpageHero(
              eyebrow: 'Работа в команде',
              title: 'Студенческие',
              titleAccent: 'отряды',
              text: 'Возможность попробовать себя в деле, поработать вместе с командой и получить новый опыт. Ниже — направления для знакомства.',
              icon: Icons.groups_rounded,
            ),
            const SizedBox(height: 18),
            const _MovementStats(),
            const SizedBox(height: 8),
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              children: <Widget>[
                Text('Данные по всей Беларуси: ', style: AppText.small(p).copyWith(fontSize: 12)),
                InlineLink(
                  label: 'БРСМ, 26.12.2025',
                  onTap: () => openHttp(
                    context,
                    'https://brsm.by/ru/employment-news-ru/view/bolee-64-tysjach-chelovek-prinjali-uchastie-v-studotrjadovskom-dvizhenii-v-belarusi-v-2025-godu-26399-2025/',
                    errorMessage: 'Не удалось открыть источник',
                  ),
                ),
                Text(' · ', style: AppText.small(p)),
                InlineLink(
                  label: '«Звязда», 07.04.2026',
                  onTap: () => openHttp(
                    context,
                    'https://zviazda.by/ru/news/brsm-pochti-63-tys-rabochih-mest-podgotovili-v-studencheskih-otryadah-v-belar/',
                    errorMessage: 'Не удалось открыть источник',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            NoticeBanner(
              title: 'Актуализация перечня',
              text: 'Ниже для примера показан перечень Гомеля на 2026 год: $placesText. Перечни по всем регионам Беларуси утверждаются ежегодно, обычно в январе.',
            ),
            const SizedBox(height: 22),
            const SectionHeader(
              eyebrow: 'Семь профилей',
              title: 'Выбирай направление',
              subtitle: 'Нажми на профиль, чтобы увидеть его вакансии.',
            ),
            const SizedBox(height: 14),
            if (profiles.isEmpty)
              Text('Направления появятся после обновления данных.', style: AppText.bodyText(p))
            else
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                padding: EdgeInsets.zero,
                itemCount: profiles.length,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: context.responsiveColumns(compact: 2, medium: 3, expanded: 3, wide: 4),
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  mainAxisExtent: context.fluidSize(164, 176),
                ),
                itemBuilder: (context, index) {
                  final profile = profiles[index];
                  return _ProfileCard(
                    profile: profile,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => ProfileScreen(profile: profile)),
                    ),
                  );
                },
              ),
            const SizedBox(height: 22),
            const _EligibilityPanel(),
            const SizedBox(height: 16),
            _OfficialPanel(
              onOpenDocuments: () => openHttp(context, 'https://minskbrsm.by/documents/7', errorMessage: 'Не удалось открыть сайт БРСМ'),
            ),
            const SizedBox(height: 12),
            Text(
              'Источник: решение Гомельского горисполкома от 30.12.2025 № 1068. Возраст и сроки уточняй у принимающей организации.',
              style: AppText.small(p).copyWith(fontSize: 12, height: 1.45),
            ),
          ],
        ),
      ),
    );
  }
}

class _MovementStats extends StatelessWidget {
  const _MovementStats();

  @override
  Widget build(BuildContext context) {
    final tiles = <(String, String)>[
      ('64 000+', 'участников студотрядовского движения в Беларуси в 2025 году'),
      ('≈63 000', 'рабочих мест подготовлено в студотрядах по стране в 2026 году'),
      ('22 000', 'из них в Минске в 2025 году'),
    ];
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          for (var i = 0; i < tiles.length; i++) ...<Widget>[
            if (i > 0) const SizedBox(width: 8),
            Expanded(child: _StatCard(value: tiles[i].$1, label: tiles[i].$2)),
          ],
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    return SurfaceCard(
      padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
      radius: 16,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            value,
            maxLines: 1,
            style: TextStyle(
              fontFamily: AppText.display,
              fontSize: 19,
              height: 1.15,
              fontWeight: FontWeight.w800,
              color: isLight ? p.primary : p.accent,
            ),
          ),
          const SizedBox(height: 4),
          Text(label, style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.profile, required this.onTap});

  final DetachmentProfile profile;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final accent = profileAccent(p, profile.accent);
    final isLight = p.brightness == Brightness.light;
    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(13),
      radius: 20,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(11)),
                child: Icon(profileIcon(profile.icon), size: 19, color: accent),
              ),
              const Spacer(),
              Text(profile.count, style: TextStyle(fontFamily: AppText.display, fontSize: 14, fontWeight: FontWeight.w800, color: accent)),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            profile.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppText.title(p).copyWith(fontSize: 15.5, height: 1.18),
          ),
          const SizedBox(height: 3),
          Text(
            profile.subtitle,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppText.small(p).copyWith(fontSize: 11.5),
          ),
          const Spacer(),
          Row(
            children: <Widget>[
              Text(
                'Вакансии',
                style: AppText.label(p).copyWith(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: isLight ? p.primary : p.accent,
                ),
              ),
              const SizedBox(width: 3),
              Icon(Icons.arrow_forward_rounded, size: 14, color: isLight ? p.primary : p.accent),
            ],
          ),
        ],
      ),
    );
  }
}

class _EligibilityPanel extends StatelessWidget {
  const _EligibilityPanel();

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final items = <(String, String)>[
      ('Возраст', 'От 14 лет, на видах работ, разрешённых для этого возраста.'),
      ('Членство', 'Для набора от ГГМК предусмотрено членство в ОО «БРСМ» (условие колледжа). Уточни у штаба колледжа.'),
      ('Медосмотр', 'Обязательный медосмотр и допуск к работе — до начала.'),
      ('Командный формат', 'Минимальный состав — 5 человек.'),
      ('Совершеннолетний командир', 'Руководитель отряда — от 18 лет.'),
    ];
    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      radius: 22,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Eyebrow('Перед формированием отряда'),
          const SizedBox(height: 8),
          Text('Кто может работать в студотряде', style: AppText.h2(p).copyWith(fontSize: 21)),
          const SizedBox(height: 14),
          for (final item in items) InfoPair(title: item.$1, text: item.$2),
          const SizedBox(height: 4),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text('Минимум 5 участников и срок от 10 дней — ', style: AppText.small(p).copyWith(fontSize: 12)),
              InlineLink(
                label: 'Инструкция № 60',
                onTap: () => openHttp(context, 'https://prg.kz/Document/?doc_id=31213431', errorMessage: 'Не удалось открыть документ'),
              ),
              Text('. Руководитель из числа совершеннолетних — ', style: AppText.small(p).copyWith(fontSize: 12)),
              InlineLink(
                label: 'Указ № 58',
                onTap: () => openHttp(context, 'https://prg.kz/document/?doc_id=32868905', errorMessage: 'Не удалось открыть документ'),
              ),
              Text('.', style: AppText.small(p).copyWith(fontSize: 12)),
            ],
          ),
        ],
      ),
    );
  }
}

/// Пара «жирный подзаголовок + пояснение» для информационных панелей.
class InfoPair extends StatelessWidget {
  const InfoPair({super.key, required this.title, required this.text, this.leading});

  final String title;
  final String text;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (leading != null) ...<Widget>[
            leading!,
            const SizedBox(width: 12),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(title, style: AppText.bodyStrong(p).copyWith(fontSize: 14.5, fontWeight: FontWeight.w700, color: p.ink)),
                const SizedBox(height: 3),
                Text(text, style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.5)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _OfficialPanel extends StatelessWidget {
  const _OfficialPanel({required this.onOpenDocuments});

  final VoidCallback onOpenDocuments;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      radius: 22,
      color: p.tint,
      borderColor: p.gold.withValues(alpha: 0.3),
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const AppLogo(size: 46),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Eyebrow('Молодёжное движение Беларуси', color: p.goldText),
                    const SizedBox(height: 6),
                    Text('Проверяй условия набора', style: AppText.h3(p)),
                    const SizedBox(height: 4),
                    Text('Перечень показывает плановые места, а не открытый набор.', style: AppText.small(p).copyWith(fontSize: 12.5, color: p.inkSoft)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: onOpenDocuments,
              style: FilledButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
              icon: const Icon(Icons.gavel_rounded, size: 18),
              label: const Text('Нормативные документы БРСМ'),
            ),
          ),
        ],
      ),
    );
  }
}
