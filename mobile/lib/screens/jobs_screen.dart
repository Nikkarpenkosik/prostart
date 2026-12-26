import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/applications_button.dart';
import '../widgets/belarus_region_map.dart';
import '../widgets/common.dart';
import '../widgets/vacancy_card.dart';
import 'job_detail_screen.dart';

/// Каталог вакансий: поиск, возраст, город, направление и карточки предложений.
class JobsScreen extends StatefulWidget {
  const JobsScreen({super.key});

  @override
  State<JobsScreen> createState() => _JobsScreenState();
}

class _JobsScreenState extends State<JobsScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _lastQuery = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Синхронизируем поле поиска с состоянием (например, после поиска с главной или сброса фильтров).
    final query = AppScope.of(context).query;
    if (query != _lastQuery && query != _searchController.text) {
      _searchController.value = TextEditingValue(
        text: query,
        selection: TextSelection.collapsed(offset: query.length),
      );
    }
    _lastQuery = query;
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _pickOption({
    required String title,
    required List<(String, String)> options,
    required String selected,
    required ValueChanged<String> onSelected,
  }) async {
    final result = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      constraints: const BoxConstraints(maxWidth: 640),
      builder: (sheetContext) {
        final p = sheetContext.palette;
        final accent = p.brightness == Brightness.light ? p.primary : p.accent;
        return ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.of(sheetContext).size.height * 0.72,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 12, 8),
                child: Row(
                  children: <Widget>[
                    Expanded(child: Text(title, style: AppText.h3(p))),
                    IconButton(
                      tooltip: 'Закрыть',
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 20),
                  children: <Widget>[
                    for (final option in options)
                      ListTile(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        title: Text(
                          option.$2,
                          style: option.$1 == selected
                              ? AppText.bodyStrong(p).copyWith(
                                  color: accent,
                                  fontWeight: FontWeight.w700,
                                )
                              : AppText.bodyText(p).copyWith(color: p.ink),
                        ),
                        trailing: option.$1 == selected
                            ? Icon(
                                Icons.check_circle_rounded,
                                color: accent,
                                size: 21,
                              )
                            : null,
                        onTap: () => Navigator.of(sheetContext).pop(option.$1),
                      ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
    if (result != null) onSelected(result);
  }

  void _pickCity(AppState state) {
    _pickOption(
      title: 'Город',
      selected: state.city,
      options: <(String, String)>[
        ('', 'Все города'),
        for (final city in state.availableCities) (city, city),
      ],
      onSelected: state.setCity,
    );
  }

  void _pickCategory(AppState state) {
    _pickOption(
      title: 'Направление',
      selected: state.category,
      options: <(String, String)>[
        ('', 'Все направления'),
        for (final category in state.availableCategories) (category, category),
      ],
      onSelected: state.setCategory,
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final vacancies = state.filteredVacancies;
    final isLight = p.brightness == Brightness.light;
    final reduceMotion =
        MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final resultSignature =
        '${state.region}|${state.query}|${state.age ?? ''}|${state.city}|${state.category}';
    final accentFg = isLight ? p.primary : p.accent;
    final accent = accentFg;

    return SafeArea(
      bottom: false,
      child: Column(
        children: <Widget>[
          const AppTopBar(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: state.refresh,
              edgeOffset: 8,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: context.pagePadding(top: 18, bottom: 28),
                children: <Widget>[
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Eyebrow('Подборка возможностей', color: accent),
                            const SizedBox(height: 8),
                            Text(
                              'Найди подходящую вакансию',
                              style: AppText.h1(p).copyWith(
                                fontSize: context.fluidSize(27, 40),
                                height: 1.06,
                                letterSpacing: context.layoutWidth < 360
                                    ? -0.8
                                    : -1.2,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Реальные предложения для подростков 14–18 лет',
                              style: AppText.small(p).copyWith(
                                fontSize: 12.5,
                                height: 1.4,
                                color: p.inkSoft,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      const ApplicationsIconButton(),
                    ],
                  ),
                  if (state.syncError != null) ...<Widget>[
                    const SizedBox(height: 12),
                    NoticeBanner(
                      title: 'Нет связи с сайтом',
                      text:
                          '${state.syncError} Показаны сохранённые данные. Потяни список вниз, чтобы обновить.',
                      tone: NoticeTone.warning,
                      icon: Icons.cloud_off_rounded,
                    ),
                  ],
                  const SizedBox(height: 16),
                  // Панель фильтров — белая карточка, как форма подбора на сайте.
                  Container(
                    padding: EdgeInsets.all(context.fluidSize(14, 20)),
                    decoration: BoxDecoration(
                      color: p.surface.withValues(alpha: 0.97),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: p.primary.withValues(
                          alpha: isLight ? 0.25 : 0.4,
                        ),
                      ),
                      boxShadow: <BoxShadow>[
                        BoxShadow(
                          color: p.shadow,
                          blurRadius: 34,
                          offset: const Offset(0, 12),
                        ),
                      ],
                    ),
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final wideLayout = constraints.maxWidth >= 760;
                        final searchBlock = Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            _FieldLabel('Поиск', color: p.muted),
                            const SizedBox(height: 6),
                            TextField(
                              key: const Key('jobs-search'),
                              controller: _searchController,
                              textInputAction: TextInputAction.search,
                              maxLength: 60,
                              onChanged: state.setQuery,
                              onSubmitted: (_) =>
                                  FocusScope.of(context).unfocus(),
                              decoration: InputDecoration(
                                hintText: 'Название, организация или город',
                                prefixIcon: Icon(
                                  Icons.search_rounded,
                                  size: 21,
                                  color: accent,
                                ),
                                counterText: '',
                                filled: false,
                                contentPadding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 13,
                                ),
                              ),
                            ),
                            const SizedBox(height: 10),
                            Divider(height: 1, color: p.line),
                            const SizedBox(height: 12),
                            _FieldLabel('Твой возраст', color: p.muted),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 7,
                              runSpacing: 7,
                              children: <Widget>[
                                _AgeChip(
                                  label: 'Любой',
                                  selected: state.age == null,
                                  onTap: () => state.setAge(null),
                                ),
                                for (final age in const <int>[
                                  14,
                                  15,
                                  16,
                                  17,
                                  18,
                                ])
                                  _AgeChip(
                                    label: '$age лет',
                                    selected: state.age == age,
                                    onTap: () => state.toggleAge(age),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Padding(
                              padding: const EdgeInsets.only(
                                left: 2,
                                bottom: 8,
                              ),
                              child: Text(
                                state.age == null
                                    ? 'Показываем вакансии, подходящие подросткам с 14 до 18 лет.'
                                    : 'Показываем вакансии, где подходит возраст ${state.age} лет.',
                                style: AppText.small(p)
                                    .copyWith(fontSize: 11.5, height: 1.4),
                              ),
                            ),
                          ],
                        );
                        final pickersBlock = Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: <Widget>[
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: _PickerButton(
                                    label: 'Город',
                                    value: state.city.isEmpty
                                        ? 'Все города'
                                        : state.city,
                                    icon: Icons.place_outlined,
                                    active: state.city.isNotEmpty,
                                    onTap: () => _pickCity(state),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _PickerButton(
                                    label: 'Направление',
                                    value: state.category.isEmpty
                                        ? 'Все направления'
                                        : state.category,
                                    icon: Icons.explore_outlined,
                                    active: state.category.isNotEmpty,
                                    onTap: () => _pickCategory(state),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            SizedBox(
                              width: double.infinity,
                              height: 48,
                              child: FilledButton(
                                onPressed: () {
                                  FocusScope.of(context).unfocus();
                                  state.setQuery(_searchController.text);
                                },
                                style: FilledButton.styleFrom(
                                  minimumSize: const Size(double.infinity, 48),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  textStyle: const TextStyle(
                                    fontFamily: AppText.body,
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    Text('Показать'),
                                    SizedBox(width: 10),
                                    Text(
                                      '→',
                                      style: TextStyle(fontSize: 18, height: 1),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        );
                        if (!wideLayout) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              searchBlock,
                              const SizedBox(height: 12),
                              DivideR(height: 1, color: p.line),
                              const SizedBox(height: 12),
                              pickersBlock,
                            ],
                          );
                        }
                        return Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Expanded(flex: 5, child: searchBlock),
                            const SizedBox(width: 22),
                            Expanded(
                              flex: 4,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: <Widget>[
                                  const SizedBox(height: 22),
                                  pickersBlock,
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    ),
                  ),
                  if (state.filtersActive) ...<Widget>[
                    const SizedBox(height: 6),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: state.resetFilters,
                        icon: const Icon(Icons.restart_alt_rounded, size: 18),
                        label: const Text('Сбросить фильтры'),
                        style: TextButton.styleFrom(
                          foregroundColor: p.muted,
                          minimumSize: const Size(44, 44),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 10,
                          ),
                          textStyle: const TextStyle(
                            fontFamily: AppText.body,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  RegionPickerCard(
                    selected: state.region,
                    counts: state.regionCounts,
                    visibleCount: vacancies.length,
                    onSelected: state.setRegion,
                  ),
                  const SizedBox(height: 14),
                  _SourcePanel(
                    onOpenBank: () => openHttp(
                      context,
                      'https://gsz.gov.by/registration/vacancy-search/',
                      errorMessage: 'Не удалось открыть сайт ГСЗ',
                    ),
                    onOpenYouth: () => openHttp(
                      context,
                      'https://gsz.gov.by/registration/temporary-employment/young/',
                      errorMessage: 'Не удалось открыть сайт ГСЗ',
                    ),
                  ),
                  const SizedBox(height: 24),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: <Widget>[
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              'ПРЕДЛОЖЕНИЯ',
                              style: AppText.eyebrow(p).copyWith(
                                color: p.red,
                                fontSize: 10,
                                letterSpacing: 1.4,
                              ),
                            ),
                            const SizedBox(height: 5),
                            Text(
                              'Подобрали для тебя',
                              style: AppText.h2(p).copyWith(
                                fontSize: context.fluidSize(21, 30),
                                letterSpacing: -0.8,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Pill(
                        pluralVacancies(vacancies.length),
                        background: p.greenSoft,
                        foreground: accentFg,
                        fontSize: 12.5,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Только реальные предложения для подростков 14–18 лет: из открытых источников и от проверенных организаций. Условия и актуальность уточняй в карточке и у работодателя.',
                    style: AppText.small(p)
                        .copyWith(fontSize: 12, height: 1.45),
                  ),
                  const SizedBox(height: 14),
                  if (vacancies.isEmpty)
                    EmptyState(
                      icon: Icons.search_off_rounded,
                      title: state.vacancies.isEmpty
                          ? 'Опубликованных вакансий пока нет'
                          : 'Пока ничего не нашлось',
                      text: state.vacancies.isEmpty
                          ? 'Сюда попадают только реальные предложения для подростков 14–18 лет: из открытых источников и от организаций после проверки модератором. Официальный банк вакансий — по ссылке выше.'
                          : 'Попробуй изменить фильтры — возможно, рядом есть другое направление.',
                      actionLabel:
                          state.vacancies.isEmpty || !state.filtersActive
                          ? null
                          : 'Сбросить фильтры',
                      onAction: state.vacancies.isEmpty
                          ? null
                          : state.resetFilters,
                    )
                  else
                    _VacancyResults(
                      vacancies: vacancies,
                      columns: context.responsiveColumns(
                        compact: 1,
                        medium: 2,
                        expanded: 3,
                        wide: 3,
                      ),
                      resultSignature: resultSignature,
                      reduceMotion: reduceMotion,
                      onOpen: (vacancy) => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => JobDetailScreen(vacancy: vacancy),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _VacancyResults extends StatelessWidget {
  const _VacancyResults({
    required this.vacancies,
    required this.columns,
    required this.resultSignature,
    required this.reduceMotion,
    required this.onOpen,
  });

  final List<Vacancy> vacancies;
  final int columns;
  final String resultSignature;
  final bool reduceMotion;
  final ValueChanged<Vacancy> onOpen;

  @override
  Widget build(BuildContext context) {
    Widget card(int i) => _SettledVacancyCard(
      key: ValueKey<String>('$resultSignature|${vacancies[i].id}|$i'),
      order: i,
      enabled: !reduceMotion,
      child: VacancyCard(
        vacancy: vacancies[i],
        onTap: () => onOpen(vacancies[i]),
      ),
    );

    if (columns <= 1) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          for (var i = 0; i < vacancies.length; i++)
            Padding(
              padding: EdgeInsets.only(
                bottom: i == vacancies.length - 1 ? 0 : 10,
              ),
              child: card(i),
            ),
        ],
      );
    }
    final gap = context.layoutWidth >= 1000 ? 14.0 : 12.0;
    final side = context.pageSide;
    final available = context.layoutWidth - side * 2;
    final cardWidth = ((available - gap * (columns - 1)) / columns)
        .floorToDouble();
    return Wrap(
      spacing: gap,
      runSpacing: gap,
      children: <Widget>[
        for (var i = 0; i < vacancies.length; i++)
          SizedBox(width: cardWidth, child: card(i)),
      ],
    );
  }
}

/// Вспомогательный разделитель с заданной толщиной (чтобы не конфликтовать с Divider из темы).
class DivideR extends StatelessWidget {
  const DivideR({super.key, required this.height, required this.color});

  final double height;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(height: height, color: color);
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text, {required this.color});

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: TextStyle(
        fontFamily: AppText.body,
        fontSize: 11,
        height: 1.3,
        fontWeight: FontWeight.w800,
        letterSpacing: 1.0,
        color: color,
      ),
    );
  }
}

class _AgeChip extends StatelessWidget {
  const _AgeChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accent = isLight ? p.primary : p.accent;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      showCheckmark: false,
      selectedColor: accent,
      backgroundColor: p.surface,
      side: BorderSide(color: selected ? accent : p.line),
      shape: const StadiumBorder(),
      labelStyle: AppText.label(p).copyWith(
        fontSize: 12.5,
        fontWeight: FontWeight.w700,
        color: selected
            ? (isLight ? p.onPrimary : const Color(0xFF0D2415))
            : p.inkSoft,
      ),
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
    );
  }
}

class _PickerButton extends StatelessWidget {
  const _PickerButton({
    required this.label,
    required this.value,
    required this.icon,
    required this.active,
    required this.onTap,
  });

  final String label;
  final String value;
  final IconData icon;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    return Material(
      color: active ? p.greenSoft : p.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(
          color: active ? p.accent.withValues(alpha: 0.55) : p.line,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(11, 9, 6, 9),
          child: Row(
            children: <Widget>[
              Icon(icon, size: 18, color: active ? accentFg : accentFg),
              const SizedBox(width: 7),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      label.toUpperCase(),
                      style: AppText.small(p).copyWith(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.8,
                        color: p.muted,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.label(p).copyWith(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: p.ink,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(Icons.expand_more_rounded, size: 20, color: p.muted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Мягкое появление карточки вакансии после смены региона или фильтра:
/// короткий подъём, без изменения высоты списка и с лесенкой для первых карточек.
class _SettledVacancyCard extends StatelessWidget {
  const _SettledVacancyCard({
    super.key,
    required this.order,
    required this.enabled,
    required this.child,
  });

  final int order;
  final bool enabled;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (!enabled) return child;
    final delay = order.clamp(0, 5) * 42;
    final total = 320 + delay;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(delay / total, 1, curve: Curves.easeOutCubic),
      builder: (context, value, child) => Opacity(
        opacity: value.clamp(0.0, 1.0),
        child: Transform.translate(
          offset: Offset(0, (1 - value) * 10),
          child: child,
        ),
      ),
      child: child,
    );
  }
}

/// Панель официального источника ГСЗ — как `.state-source-panel` на сайте:
/// белая карточка с красно-зелёными полосами сверху и снизу, флагом, ссылками и индексом.
class _SourcePanel extends StatelessWidget {
  const _SourcePanel({required this.onOpenBank, required this.onOpenYouth});

  final VoidCallback onOpenBank;
  final VoidCallback onOpenYouth;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accent = isLight ? p.primary : p.accent;
    final redStripe = isLight
        ? const Color(0xFFCD2027)
        : const Color(0xFFE9757A);
    final greenStripe = isLight
        ? const Color(0xFF088B44)
        : const Color(0xFF79C98E);
    return LayoutBuilder(
      builder: (context, constraints) {
        final w = constraints.maxWidth;
        final narrow = w < 560;
        final compact = w < 380;
        final showIndex = w >= 530;
        final emblemW = compact ? 37.0 : (narrow ? 44.0 : 62.0);
        final padH = compact ? 12.0 : (narrow ? 14.0 : 24.0);
        final padV = compact ? 15.0 : (narrow ? 17.0 : 22.0);
        final headingSize = compact ? 18.0 : (narrow ? 20.0 : 24.0);
        final textSize = compact ? 11.0 : (narrow ? 11.5 : 13.0);
        return Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: p.surface,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: p.line),
            boxShadow: <BoxShadow>[
              BoxShadow(
                color: p.primary.withValues(alpha: isLight ? 0.06 : 0),
                blurRadius: 30,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: Stack(
            children: <Widget>[
              Positioned(
                left: 0,
                right: 0,
                top: 0,
                height: 3,
                child: ColoredBox(color: redStripe),
              ),
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                height: 3,
                child: ColoredBox(color: greenStripe),
              ),
              Padding(
                padding: EdgeInsets.fromLTRB(padH, padV + 3, padH, padV + 3),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: <Widget>[
                    SizedBox(
                      width: emblemW,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: <Widget>[
                              Container(
                                width: emblemW * 19 / 38,
                                height: compact ? 3.5 : 4,
                                color: redStripe,
                              ),
                              Container(
                                width: emblemW * 19 / 38,
                                height: compact ? 3.5 : 4,
                                color: greenStripe,
                              ),
                            ],
                          ),
                          const SizedBox(height: 7),
                          Image.asset(
                            'assets/images/belarus_flag.webp',
                            width: emblemW,
                            height: emblemW / 2,
                            fit: BoxFit.contain,
                            semanticLabel: 'Флаг Республики Беларусь',
                          ),
                        ],
                      ),
                    ),
                    SizedBox(width: compact ? 11 : (narrow ? 14 : 22)),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            'ПРИОРИТЕТНЫЙ ОФИЦИАЛЬНЫЙ ИСТОЧНИК',
                            style: AppText.eyebrow(p).copyWith(
                              fontSize: compact ? 9 : 10,
                              letterSpacing: compact ? 0.8 : 1.4,
                              color: accent,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            'ГСЗ — официальный источник вакансий',
                            style: AppText.title(p).copyWith(
                              fontSize: headingSize,
                              height: 1.22,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.4,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            'Официальный банк вакансий Республики Беларусь.',
                            style: AppText.small(p).copyWith(
                              fontSize: textSize,
                              height: 1.55,
                              color: p.muted,
                            ),
                          ),
                          const SizedBox(height: 13),
                          SizedBox(
                            width: narrow ? double.infinity : null,
                            height: 42,
                            child: FilledButton(
                              onPressed: onOpenBank,
                              style: FilledButton.styleFrom(
                                minimumSize: Size(
                                  narrow ? double.infinity : 190,
                                  42,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 15,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(
                                    narrow ? 4 : 6,
                                  ),
                                ),
                                textStyle: const TextStyle(
                                  fontFamily: AppText.body,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  Flexible(
                                    child: Text(
                                      'Открыть банк вакансий',
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  SizedBox(width: 8),
                                  Icon(Icons.north_east_rounded, size: 16),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 10),
                          Align(
                            alignment: Alignment.centerLeft,
                            child: InkWell(
                              onTap: onOpenYouth,
                              borderRadius: BorderRadius.circular(4),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 2,
                                ),
                                child: Text(
                                  'Работа для школьников и студентов ↗',
                                  style: AppText.small(p).copyWith(
                                    fontSize: compact ? 11 : 11.5,
                                    fontWeight: FontWeight.w800,
                                    color: p.inkSoft,
                                    decoration: TextDecoration.underline,
                                    decorationColor: greenStripe,
                                    decorationThickness: 1.3,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (showIndex) ...<Widget>[
                      const SizedBox(width: 12),
                      Container(
                        constraints: const BoxConstraints(minWidth: 68),
                        padding: const EdgeInsets.only(left: 14),
                        decoration: BoxDecoration(
                          border: Border(left: BorderSide(color: p.line)),
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Text(
                              '01',
                              style: TextStyle(
                                fontFamily: AppText.display,
                                fontSize: 30,
                                height: 1.0,
                                fontWeight: FontWeight.w800,
                                letterSpacing: -1.6,
                                color: accent,
                              ),
                            ),
                            const SizedBox(height: 5),
                            Text(
                              'ГСЗ\nБЕЛАРУСЬ',
                              textAlign: TextAlign.center,
                              style: AppText.small(p).copyWith(
                                fontSize: 9.5,
                                height: 1.5,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 1.1,
                                color: p.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
