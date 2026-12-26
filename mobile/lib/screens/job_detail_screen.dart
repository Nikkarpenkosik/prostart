import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/ai_sheet.dart';
import '../widgets/common.dart';
import 'my_applications_screen.dart';

/// Подробная карточка вакансии: факты, описание, требования, источник, ИИ-пояснение и отклик.
class JobDetailScreen extends StatelessWidget {
  const JobDetailScreen({super.key, required this.vacancy});

  final Vacancy vacancy;

  Vacancy _fresh(AppState state) {
    for (final item in state.vacancies) {
      if (item.id == vacancy.id) return item;
    }
    return vacancy;
  }

  Future<void> _save(BuildContext context, AppState state, Vacancy item) async {
    final added = await state.saveApplication(
      id: item.id,
      title: item.title,
      employer: item.employer,
      city: item.city,
    );
    if (!context.mounted) return;
    showAppSnack(
      context,
      added
          ? 'Вакансия сохранена в «Мои отклики». Отклик подаётся на сайте источника.'
          : 'Вакансия уже в «Мои отклики»',
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final current = _fresh(state);
    final status = effectiveStatus(current);
    final isOpen = status == 'open';
    final saved = state.isSaved(current.id);
    final sourceUrl = safeHttpUrl(current.sourceUrl);
    final externalUrl = sourceUrl.isNotEmpty
        ? sourceUrl
        : safeHttpUrl(current.gszUrl);
    final hasExternal = externalUrl.isNotEmpty;
    final botUrl = isOpen
        ? vacancyBotStartUrl(current.id, botUsername: state.botUsername)
        : null;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Вакансия'),
        actions: <Widget>[
          if (isOpen)
            IconButton(
              tooltip: saved
                  ? 'Открыть «Мои отклики»'
                  : 'Сохранить в «Мои отклики»',
              onPressed: saved
                  ? () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const MyApplicationsScreen(),
                      ),
                    )
                  : () => _save(context, state, current),
              icon: Icon(
                saved
                    ? Icons.bookmark_added_rounded
                    : Icons.bookmark_add_outlined,
                color: saved ? accentFg : p.ink,
              ),
            ),
        ],
      ),
      body: ListView(
        padding: context.pagePadding(
          top: 4,
          bottom: 24,
          maxWidth: AppLayout.maxArticleWidth,
        ),
        children: <Widget>[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              Pill(
                current.category,
                background: p.greenSoft,
                foreground: accentFg,
              ),
              Pill(current.tag, background: p.goldSoft, foreground: p.goldText),
              if (!isOpen)
                Pill(
                  status == 'filled' ? 'Набор завершён' : 'Неактуально',
                  background: p.redSoft,
                  foreground: p.red,
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            current.title,
            style: AppText.h1Small(p).copyWith(
              fontSize: context.fluidSize(24, 36),
              letterSpacing: context.layoutWidth < 360 ? -0.4 : -0.6,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            current.employer,
            style: AppText.bodyText(p).copyWith(
              fontSize: 15.5,
              fontWeight: FontWeight.w600,
              color: p.ink,
            ),
          ),
          const SizedBox(height: 18),
          _FactsGrid(vacancy: current),
          const SizedBox(height: 16),
          SurfaceCard(
            key: const Key('job-ai-card'),
            onTap: () => showAiSheet(
              context,
              title: current.title,
              category: current.category,
            ),
            color: p.greenSoft,
            borderColor: p.accent.withValues(alpha: 0.25),
            shadow: false,
            radius: 18,
            padding: const EdgeInsets.all(14),
            child: Row(
              children: <Widget>[
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: p.surface,
                    shape: BoxShape.circle,
                    border: Border.all(color: p.accent.withValues(alpha: 0.25)),
                  ),
                  child: Icon(
                    Icons.auto_awesome_rounded,
                    size: 20,
                    color: accentFg,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        'Спросить у ИИ',
                        style: AppText.title(p).copyWith(fontSize: 15.5),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Коротко объяснит, в чём суть работы и что важно знать',
                        style: AppText.small(p)
                            .copyWith(fontSize: 12, color: p.inkSoft),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right_rounded, color: accentFg),
              ],
            ),
          ),
          const SizedBox(height: 22),
          Text('О предложении', style: AppText.h3(p)),
          const SizedBox(height: 8),
          Text(
            current.description.isNotEmpty
                ? current.description
                : current.displayShort,
            style: AppText.bodyText(p).copyWith(fontSize: 14.5, height: 1.6),
          ),
          if (current.requirements.isNotEmpty) ...<Widget>[
            const SizedBox(height: 22),
            Text('Что важно для участия', style: AppText.h3(p)),
            const SizedBox(height: 10),
            for (final requirement in current.requirements)
              BulletItem(requirement),
          ],
          if (safeHttpUrl(current.gszUrl).isNotEmpty) ...<Widget>[
            const SizedBox(height: 16),
            SurfaceCard(
              onTap: () => openHttp(
                context,
                current.gszUrl,
                errorMessage: 'Не удалось открыть сайт ГСЗ',
              ),
              radius: 16,
              shadow: false,
              padding: const EdgeInsets.all(14),
              child: Row(
                children: <Widget>[
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: p.greenSoft,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Icon(
                      Icons.verified_outlined,
                      size: 21,
                      color: accentFg,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          'Запись в банке вакансий ГСЗ',
                          style: AppText.title(p).copyWith(fontSize: 14.5),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Откроется на gsz.gov.by',
                          style: AppText.small(p).copyWith(fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                  Icon(Icons.north_east_rounded, size: 18, color: accentFg),
                ],
              ),
            ),
          ],
          const SizedBox(height: 18),
          if (sourceUrl.isNotEmpty) ...<Widget>[
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              children: <Widget>[
                Text(
                  'Источник: ',
                  style: AppText.small(p).copyWith(fontSize: 12.5),
                ),
                InlineLink(
                  label: current.sourceName.isNotEmpty
                      ? current.sourceName
                      : 'Открытый источник',
                  onTap: () => openHttp(
                    context,
                    sourceUrl,
                    errorMessage: 'Не удалось открыть источник',
                  ),
                ),
              ],
            ),
          ] else if (current.sourceName.isNotEmpty)
            Text(
              'Источник: ${current.sourceName}',
              style: AppText.small(p).copyWith(fontSize: 12.5),
            ),
          if ((current.validUntil ?? '').isNotEmpty ||
              (current.publishedAt ?? '').isNotEmpty) ...<Widget>[
            const SizedBox(height: 4),
            Text(
              <String>[
                if (formatIsoDate(current.validUntil).isNotEmpty)
                  'Актуально до ${formatIsoDate(current.validUntil)}',
                if (formatIsoDate(current.publishedAt).isNotEmpty)
                  'Опубликовано ${formatIsoDate(current.publishedAt)}',
              ].join(' · '),
              style: AppText.small(p).copyWith(fontSize: 12),
            ),
          ],
          if (!isOpen) ...<Widget>[
            const SizedBox(height: 16),
            NoticeBanner(
              title: status == 'filled'
                  ? 'Набор завершён'
                  : 'Объявление неактуально',
              text: status == 'filled'
                  ? 'Набор по этой вакансии уже завершён.${hasExternal ? ' Проверь статус на сайте источника.' : ''}'
                  : 'Объявление снято с публикации или срок его актуальности истёк.${hasExternal ? ' Проверь статус на сайте источника.' : ''}',
              tone: NoticeTone.warning,
              icon: Icons.event_busy_rounded,
            ),
          ],
          const SizedBox(height: 20),
          Text(
            'ПРОСТАРТ — навигатор по возможностям, а не работодатель. Условия и порядок оформления уточняй у работодателя; мы не передаём твои данные третьим лицам.',
            style: AppText.small(p).copyWith(fontSize: 12, height: 1.45),
          ),
        ],
      ),
      bottomNavigationBar: _ActionBar(
        vacancy: current,
        isOpen: isOpen,
        saved: saved,
        externalUrl: hasExternal ? externalUrl : null,
        botUrl: botUrl,
        onOpenSource: () => openHttp(
          context,
          externalUrl,
          errorMessage: 'Не удалось открыть сайт источника',
        ),
        onOpenBot: () => openHttp(
          context,
          botUrl,
          errorMessage: 'Не удалось открыть Telegram-бота',
        ),
        onSave: () => _save(context, state, current),
      ),
    );
  }
}

class _FactsGrid extends StatelessWidget {
  const _FactsGrid({required this.vacancy});

  final Vacancy vacancy;

  @override
  Widget build(BuildContext context) {
    final facts = <(String, String)>[
      ('ГОРОД', vacancy.city.isEmpty ? 'Беларусь' : vacancy.city),
      ('ОПЛАТА', vacancy.displayPay),
      ('ГРАФИК', vacancy.displaySchedule),
      ('ВОЗРАСТ', vacancy.displayAge),
    ];
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth >= 700) {
          return IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                for (var i = 0; i < facts.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(width: 10),
                  Expanded(
                    child: _FactTile(label: facts[i].$1, value: facts[i].$2),
                  ),
                ],
              ],
            ),
          );
        }
        return Column(
          children: <Widget>[
            for (var row = 0; row < 2; row++) ...<Widget>[
              if (row > 0) const SizedBox(height: 10),
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    Expanded(
                      child: _FactTile(
                        label: facts[row * 2].$1,
                        value: facts[row * 2].$2,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _FactTile(
                        label: facts[row * 2 + 1].$1,
                        value: facts[row * 2 + 1].$2,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _FactTile extends StatelessWidget {
  const _FactTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return SurfaceCard(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 13),
      radius: 16,
      shadow: false,
      color: p.surfaceSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            label,
            style: AppText.small(p).copyWith(
              fontSize: 10,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.8,
              color: p.muted,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppText.title(p).copyWith(fontSize: 14.5),
          ),
        ],
      ),
    );
  }
}

class _ActionBar extends StatelessWidget {
  const _ActionBar({
    required this.vacancy,
    required this.isOpen,
    required this.saved,
    required this.externalUrl,
    required this.botUrl,
    required this.onOpenSource,
    required this.onOpenBot,
    required this.onSave,
  });

  final Vacancy vacancy;
  final bool isOpen;
  final bool saved;
  final String? externalUrl;
  final String? botUrl;
  final VoidCallback onOpenSource;
  final VoidCallback onOpenBot;
  final VoidCallback onSave;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final List<Widget> children;
    if (!isOpen) {
      children = <Widget>[
        Text(
          'Предложение больше не активно. Отклик по нему сохранить нельзя.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(fontSize: 12.5, color: p.inkSoft),
        ),
        if (externalUrl != null) ...<Widget>[
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: onOpenSource,
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(double.infinity, 48),
            ),
            icon: const Icon(Icons.north_east_rounded, size: 18),
            label: Text('Проверить статус на ${vacancy.sourceHost}'),
          ),
        ],
      ];
    } else if (externalUrl != null) {
      children = <Widget>[
        FilledButton.icon(
          onPressed: onOpenSource,
          icon: const Icon(Icons.north_east_rounded, size: 19),
          label: Text('Открыть на ${vacancy.sourceHost}'),
        ),
        if (botUrl != null) ...<Widget>[
          const SizedBox(height: 8),
          OutlinedButton.icon(
            key: const Key('job-bot'),
            onPressed: onOpenBot,
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(double.infinity, 48),
            ),
            icon: const Icon(Icons.send_rounded, size: 18),
            label: const Text('Откликнуться через бота'),
          ),
        ],
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('job-save'),
          onPressed: saved ? null : onSave,
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(double.infinity, 48),
          ),
          icon: Icon(
            saved ? Icons.bookmark_added_rounded : Icons.bookmark_add_outlined,
            size: 19,
          ),
          label: Text(
            saved ? 'Сохранено в «Мои отклики»' : 'Сохранить в «Мои отклики»',
          ),
        ),
        const SizedBox(height: 8),
        Text(
          botUrl != null
              ? 'Отклик через бота уйдёт работодателю и куратору. Кнопка «Открыть на ${vacancy.sourceHost}» открывает вакансию на сайте источника.'
              : 'Отклик подаётся на сайте источника — мы не передаём твои данные третьим лицам.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.35),
        ),
      ];
    } else {
      children = <Widget>[
        if (botUrl != null) ...<Widget>[
          FilledButton.icon(
            key: const Key('job-bot'),
            onPressed: onOpenBot,
            icon: const Icon(Icons.send_rounded, size: 19),
            label: const Text('Откликнуться через бота'),
          ),
          const SizedBox(height: 8),
        ],
        OutlinedButton.icon(
          key: const Key('job-save'),
          onPressed: saved
              ? () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const MyApplicationsScreen(),
                  ),
                )
              : onSave,
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(double.infinity, 48),
          ),
          icon: Icon(
            saved ? Icons.check_circle_rounded : Icons.bookmark_add_outlined,
            size: 19,
          ),
          label: Text(
            saved ? 'Открыть «Мои отклики»' : 'Сохранить в «Мои отклики»',
          ),
        ),
        const SizedBox(height: 8),
        Text(
          saved
              ? 'Отклик сохранён. Условия и возможность трудоустройства уточняй у работодателя.'
              : botUrl != null
              ? 'Бот по шагам спросит имя и сообщение и передаст отклик организации.'
              : 'Условия и возможность трудоустройства уточняются у работодателя.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.35),
        ),
      ];
    }

    return Container(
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
      child: SafeArea(
        top: false,
        child: ResponsiveMaxWidth(
          maxWidth: AppLayout.maxArticleWidth,
          top: 12,
          bottom: 10,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: children,
          ),
        ),
      ),
    );
  }
}

/// Маленькая подсказка для кнопки «Открыть» в теме (не используется в разметке напрямую).
const Color kJobActionAccent = Color(0xFF286E44);
