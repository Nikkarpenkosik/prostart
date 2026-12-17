import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/applications_button.dart';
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
      builder: (sheetContext) {
        final p = sheetContext.palette;
        return ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(sheetContext).size.height * 0.72),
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
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        title: Text(
                          option.$2,
                          style: option.$1 == selected
                              ? AppText.bodyStrong(p).copyWith(color: p.brightness == Brightness.light ? p.primary : p.accent, fontWeight: FontWeight.w700)
                              : AppText.bodyText(p).copyWith(color: p.ink),
                        ),
                        trailing: option.$1 == selected
                            ? Icon(Icons.check_circle_rounded, color: p.brightness == Brightness.light ? p.primary : p.accent, size: 21)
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
    final accentFg = isLight ? p.primary : p.accent;

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: state.refresh,
        edgeOffset: 8,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text('Вакансии', style: AppText.h1Small(p)),
                      const SizedBox(height: 3),
                      Text(
                        'Реальные предложения для подростков 14–18 лет',
                        style: AppText.small(p).copyWith(fontSize: 13),
                      ),
                    ],
                  ),
                ),
                const ApplicationsIconButton(),
              ],
            ),
            if (state.syncError != null) ...<Widget>[
              const SizedBox(height: 12),
              const NoticeBanner(
                title: 'Нет связи с сайтом',
                text: 'Показаны сохранённые данные. Потяни список вниз, чтобы обновить.',
                tone: NoticeTone.warning,
                icon: Icons.cloud_off_rounded,
              ),
            ],
            const SizedBox(height: 16),
            TextField(
              key: const Key('jobs-search'),
              controller: _searchController,
              textInputAction: TextInputAction.search,
              maxLength: 60,
              onChanged: state.setQuery,
              decoration: InputDecoration(
                hintText: 'Название, организация или город',
                prefixIcon: const Icon(Icons.search_rounded, size: 21),
                counterText: '',
                suffixIcon: _searchController.text.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Очистить поиск',
                        onPressed: () {
                          _searchController.clear();
                          state.setQuery('');
                        },
                        icon: const Icon(Icons.close_rounded, size: 20),
                      ),
              ),
            ),
            const SizedBox(height: 14),
            Text('Твой возраст', style: AppText.label(p).copyWith(fontWeight: FontWeight.w700, color: p.ink)),
            const SizedBox(height: 8),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              child: Row(
                children: <Widget>[
                  _AgeChip(label: 'Любой', selected: state.age == null, onTap: () => state.setAge(null)),
                  for (final age in const <int>[14, 15, 16, 17, 18])
                    _AgeChip(label: '$age лет', selected: state.age == age, onTap: () => state.toggleAge(age)),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: <Widget>[
                Expanded(
                  child: _PickerButton(
                    label: 'Город',
                    value: state.city.isEmpty ? 'Все города' : state.city,
                    icon: Icons.place_outlined,
                    active: state.city.isNotEmpty,
                    onTap: () => _pickCity(state),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _PickerButton(
                    label: 'Направление',
                    value: state.category.isEmpty ? 'Все направления' : state.category,
                    icon: Icons.explore_outlined,
                    active: state.category.isNotEmpty,
                    onTap: () => _pickCategory(state),
                  ),
                ),
              ],
            ),
            if (state.filtersActive) ...<Widget>[
              const SizedBox(height: 4),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: state.resetFilters,
                  icon: const Icon(Icons.restart_alt_rounded, size: 18),
                  label: const Text('Сбросить фильтры'),
                  style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8)),
                ),
              ),
            ],
            const SizedBox(height: 12),
            _SourcePanel(
              onOpenBank: () => openHttp(context, 'https://gsz.gov.by/registration/vacancy-search/', errorMessage: 'Не удалось открыть сайт ГСЗ'),
              onOpenYouth: () => openHttp(context, 'https://gsz.gov.by/registration/temporary-employment/young/', errorMessage: 'Не удалось открыть сайт ГСЗ'),
            ),
            const SizedBox(height: 20),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      const Eyebrow('Предложения'),
                      const SizedBox(height: 6),
                      Text('Подобрали для тебя', style: AppText.h2(p).copyWith(fontSize: 21)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Pill(pluralVacancies(vacancies.length), background: p.greenSoft, foreground: accentFg, fontSize: 12.5),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Реальные предложения из открытых источников и от проверенных организаций. Условия и актуальность уточняй в карточке и у работодателя.',
              style: AppText.small(p).copyWith(fontSize: 12, height: 1.4),
            ),
            const SizedBox(height: 14),
            if (vacancies.isEmpty)
              EmptyState(
                icon: Icons.search_off_rounded,
                title: state.vacancies.isEmpty ? 'Опубликованных вакансий пока нет' : 'Пока ничего не нашлось',
                text: state.vacancies.isEmpty
                    ? 'Сюда попадают только реальные предложения: из открытых источников и от организаций после проверки модератором. Официальный банк вакансий — по ссылке выше.'
                    : 'Попробуй изменить фильтры — возможно, рядом есть другое направление.',
                actionLabel: state.vacancies.isEmpty || !state.filtersActive ? null : 'Сбросить фильтры',
                onAction: state.vacancies.isEmpty ? null : state.resetFilters,
              )
            else
              for (final vacancy in vacancies)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: VacancyCard(
                    vacancy: vacancy,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => JobDetailScreen(vacancy: vacancy)),
                    ),
                  ),
                ),
          ],
        ),
      ),
    );
  }
}

class _AgeChip extends StatelessWidget {
  const _AgeChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
        showCheckmark: false,
        selectedColor: p.primary,
        backgroundColor: p.surface,
        side: BorderSide(color: selected ? p.primary : p.line),
        labelStyle: AppText.label(p).copyWith(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: selected ? p.onPrimary : p.inkSoft,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
      ),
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
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: active ? p.accent.withValues(alpha: 0.5) : p.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
          child: Row(
            children: <Widget>[
              Icon(icon, size: 19, color: active ? accentFg : p.muted),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      label.toUpperCase(),
                      style: AppText.small(p).copyWith(fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 0.6, color: active ? accentFg : p.muted),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w700, color: p.ink),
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

class _SourcePanel extends StatelessWidget {
  const _SourcePanel({required this.onOpenBank, required this.onOpenYouth});

  final VoidCallback onOpenBank;
  final VoidCallback onOpenYouth;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return SurfaceCard(
      padding: const EdgeInsets.all(15),
      radius: 20,
      shadow: false,
      color: p.surfaceSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 46,
                height: 34,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(7), border: Border.all(color: p.surface, width: 2), boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 6, offset: const Offset(0, 2))]),
                child: const ClipRRect(
                  borderRadius: BorderRadius.all(Radius.circular(5)),
                  child: RemoteImage(url: 'assets/belarus-flag.webp', semanticLabel: 'Флаг Республики Беларусь'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text('ПРИОРИТЕТНЫЙ ОФИЦИАЛЬНЫЙ ИСТОЧНИК', style: AppText.eyebrow(p).copyWith(fontSize: 10, letterSpacing: 0.8)),
                    const SizedBox(height: 4),
                    Text('ГСЗ — официальный источник вакансий', style: AppText.title(p).copyWith(fontSize: 15.5)),
                    const SizedBox(height: 3),
                    Text('Официальный банк вакансий Республики Беларусь.', style: AppText.small(p).copyWith(fontSize: 12.5)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 16,
            runSpacing: 2,
            children: <Widget>[
              InlineLink(label: 'Открыть банк вакансий', onTap: onOpenBank),
              InlineLink(label: 'Работа для школьников и студентов', onTap: onOpenYouth),
            ],
          ),
        ],
      ),
    );
  }
}
