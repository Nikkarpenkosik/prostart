import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../data/app_state.dart';
import '../logic.dart';
import '../models.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/news_feed.dart';
import 'activity_screen.dart';
import 'profile_screen.dart';
import 'rights_screen.dart';

/// Главная в стиле сайта ПРОСТАРТ: зимний фон, белая hero-карточка с каруселью,
/// лента «Беларусь», поиск, направления, «В фокусе» и блок «Уверенный старт».
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _searchController = TextEditingController();

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _submitSearch() {
    AppScope.read(context).searchInCatalog(_searchController.text);
  }

  void _openFeedEntry(NewsFeedEntry entry) {
    if (entry.kind == NewsKind.news) {
      openHttp(context, entry.url, errorMessage: 'Не удалось открыть публикацию');
      return;
    }
    switch (entry.route) {
      case 'activity':
        Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ActivityScreen()));
      default:
        // Актуальный набор волонтёров живёт на вкладке «Волонтёры».
        AppScope.read(context).setTabIndex(3);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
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
                padding: const EdgeInsets.only(bottom: 28),
                children: <Widget>[
                  if (state.syncError != null)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
                      child: NoticeBanner(
                        title: 'Нет связи с сайтом',
                        text: '${state.syncError} Показаны сохранённые данные. Потяни список вниз, чтобы обновить.',
                        tone: NoticeTone.warning,
                        icon: Icons.cloud_off_rounded,
                      ),
                    ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 16, 14, 0),
                    child: _HeroIntro(gallery: state.gallery),
                  ),
                  const Padding(
                    padding: EdgeInsets.fromLTRB(14, 16, 14, 0),
                    child: _BelarusRibbon(),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 20, 14, 0),
                    child: _SearchCard(controller: _searchController, onSubmit: _submitSearch),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
                    child: _StatsStrip(state: state),
                  ),
                  const SizedBox(height: 26),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: SectionHeader(
                      eyebrow: 'Направления',
                      title: 'Кем можно поработать в отряде',
                      subtitle: 'Семь профилей студенческих отрядов — выбери близкое.',
                      trailing: TextButton(
                        onPressed: () => state.setTabIndex(2),
                        child: const Text('Все →'),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  _DirectionsPreview(profiles: state.profiles),
                  const SizedBox(height: 26),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: NewsFeedSection(
                      entries: state.newsFeed,
                      onOpen: _openFeedEntry,
                      maxVisible: 6,
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 16, 14, 0),
                    child: _SafetyBand(
                      onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const RightsScreen())),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 28, 14, 0),
                    child: _HomeFooter(state: state),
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

/// Белая hero-карточка как `.home-intro`: надзаголовок, заголовок с красной строкой,
/// пояснение, преимущество и карусель фотографий отрядов.
class _HeroIntro extends StatelessWidget {
  const _HeroIntro({required this.gallery});

  final List<GalleryItem> gallery;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    final accent = isDark ? p.accent : p.primary;
    final titleStyle = AppText.h1(p).copyWith(fontSize: 34, height: 1.05, letterSpacing: -1.5);
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 26, 20, 20),
      decoration: BoxDecoration(
        color: p.surface.withValues(alpha: 0.98),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: p.primary.withValues(alpha: isDark ? 0.42 : 0.32)),
        boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 44, offset: const Offset(0, 16))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Eyebrow('Твой старт в работе', color: accent),
          const SizedBox(height: 16),
          Text.rich(
            TextSpan(
              children: <InlineSpan>[
                TextSpan(text: 'Первая работа.\n', style: titleStyle.copyWith(color: p.ink)),
                TextSpan(text: 'С уверенностью.', style: titleStyle.copyWith(color: p.red)),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Подработка, первый опыт и новые навыки — в одном месте. Начни с того, что тебе интересно.',
            style: AppText.bodyText(p).copyWith(fontSize: 15, height: 1.65, color: p.inkSoft),
          ),
          const SizedBox(height: 14),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 27,
                height: 27,
                decoration: BoxDecoration(color: const Color(0xFF238D50).withValues(alpha: isDark ? 0.22 : 0.1), shape: BoxShape.circle),
                alignment: Alignment.center,
                child: Icon(Icons.verified_user_outlined, size: 15, color: accent),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(top: 3),
                  child: Text(
                    'Изучай условия и задавай вопросы до отклика',
                    style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w700, color: p.inkSoft, height: 1.4),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          _HeroCarousel(items: gallery),
        ],
      ),
    );
  }
}

/// Карусель фотографий отрядов с тёмной плашкой-подписью, стрелками, нумерованными
/// точками и кнопкой «Пауза» — как в `.hero-carousel` на сайте.
class _HeroCarousel extends StatefulWidget {
  const _HeroCarousel({required this.items});

  final List<GalleryItem> items;

  @override
  State<_HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<_HeroCarousel> {
  final PageController _controller = PageController();
  final ScrollController _dotsController = ScrollController();
  Timer? _timer;
  int _index = 0;
  bool _paused = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => _next());
  }

  @override
  void didUpdateWidget(covariant _HeroCarousel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.items.length != widget.items.length) {
      _index = 0;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _controller.hasClients) _controller.jumpToPage(0);
        _centerActiveDot(0);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    _dotsController.dispose();
    super.dispose();
  }

  void _next() {
    if (!mounted || _paused || widget.items.length < 2 || !_controller.hasClients) return;
    final next = (_index + 1) % widget.items.length;
    _controller.animateToPage(next, duration: const Duration(milliseconds: 520), curve: Curves.easeOutCubic);
  }

  void _previous() {
    if (!_controller.hasClients || widget.items.length < 2) return;
    final prev = (_index - 1 + widget.items.length) % widget.items.length;
    _animateTo(prev);
  }

  void _goTo(int index) {
    if (!_controller.hasClients) return;
    _animateTo(index);
  }

  void _animateTo(int index) {
    _controller.animateToPage(index, duration: const Duration(milliseconds: 380), curve: Curves.easeOutCubic);
  }

  void _onPageChanged(int index) {
    setState(() => _index = index);
    _centerActiveDot(index);
  }

  /// Прокручивает ряд нумерованных точек так, чтобы активная была видна.
  void _centerActiveDot(int index) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_dotsController.hasClients) return;
      const step = 25.0;
      final max = _dotsController.position.maxScrollExtent;
      final target = (index * step - 48).clamp(0.0, max);
      _dotsController.animateTo(target, duration: const Duration(milliseconds: 240), curve: Curves.easeOut);
    });
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.items;
    if (items.isEmpty) return const SizedBox.shrink();
    final safeIndex = _index >= items.length ? 0 : _index;
    return SizedBox(
      height: 280,
      child: ClipRRect(
        borderRadius: const BorderRadius.only(
          topLeft: Radius.circular(8),
          topRight: Radius.circular(8),
          bottomLeft: Radius.circular(43),
          bottomRight: Radius.circular(8),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: <Widget>[
            PageView.builder(
              controller: _controller,
              itemCount: items.length,
              onPageChanged: _onPageChanged,
              itemBuilder: (context, index) {
                final item = items[index];
                return Stack(
                  fit: StackFit.expand,
                  children: <Widget>[
                    RemoteImage(
                      url: item.image,
                      semanticLabel: '${item.kind} ${item.name}, ${item.school}',
                    ),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: <Color>[
                            Colors.black.withValues(alpha: 0.0),
                            Colors.black.withValues(alpha: 0.06),
                            Colors.black.withValues(alpha: 0.28),
                          ],
                          stops: const <double>[0, 0.55, 1],
                        ),
                      ),
                    ),
                    Positioned(
                      left: 10,
                      right: 10,
                      bottom: 56,
                      child: Container(
                        padding: const EdgeInsets.fromLTRB(11, 10, 11, 10),
                        decoration: BoxDecoration(
                          color: const Color(0xFF14231B).withValues(alpha: 0.88),
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(color: Colors.white.withValues(alpha: 0.55)),
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              item.name,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: AppText.body,
                                fontSize: 14.5,
                                height: 1.35,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              [item.school, item.city].where((part) => part.isNotEmpty).join(' · '),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: AppText.body,
                                fontSize: 11.5,
                                height: 1.45,
                                fontWeight: FontWeight.w500,
                                color: Color(0xFFF2F5F2),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
            if (items.length > 1)
              Positioned(
                left: 10,
                right: 10,
                bottom: 10,
                child: Row(
                  children: <Widget>[
                    _HeroControlButton(label: '←', tooltip: 'Предыдущая фотография', onTap: _previous),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Center(
                        child: SingleChildScrollView(
                          controller: _dotsController,
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              for (var i = 0; i < items.length; i++)
                                Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 1.5),
                                  child: _HeroDot(number: i + 1, active: i == safeIndex, onTap: () => _goTo(i)),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 4),
                    _HeroControlButton(label: '→', tooltip: 'Следующая фотография', onTap: _next),
                    const SizedBox(width: 4),
                    _HeroControlButton(
                      label: _paused ? 'Играть' : 'Пауза',
                      tooltip: _paused ? 'Продолжить смену фотографий' : 'Приостановить смену фотографий',
                      onTap: () => setState(() => _paused = !_paused),
                      minWidth: 56,
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _HeroControlButton extends StatelessWidget {
  const _HeroControlButton({
    required this.label,
    required this.tooltip,
    required this.onTap,
    this.minWidth = 32,
  });

  final String label;
  final String tooltip;
  final VoidCallback onTap;
  final double minWidth;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: Colors.white,
        shape: StadiumBorder(side: BorderSide(color: const Color(0xFF91A397).withValues(alpha: 0.9))),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: BoxConstraints(minWidth: minWidth, minHeight: 32),
            height: 32,
            padding: EdgeInsets.symmetric(horizontal: minWidth > 40 ? 8 : 6),
            alignment: Alignment.center,
            child: Text(
              label,
              style: const TextStyle(
                fontFamily: AppText.body,
                fontSize: 11.5,
                height: 1.1,
                fontWeight: FontWeight.w800,
                color: Color(0xFF183C29),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _HeroDot extends StatelessWidget {
  const _HeroDot({required this.number, required this.active, required this.onTap});

  final int number;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: active,
      label: 'Фотография $number',
      child: Material(
        color: active ? const Color(0xFF286E44) : Colors.white,
        shape: StadiumBorder(side: BorderSide(color: active ? const Color(0xFF286E44) : const Color(0xFF91A397))),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            width: 22,
            height: 28,
            child: Center(
              child: Text(
                '$number',
                style: TextStyle(
                  fontFamily: AppText.body,
                  fontSize: 10.5,
                  height: 1.1,
                  fontWeight: FontWeight.w800,
                  color: active ? Colors.white : const Color(0xFF183C29),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Полоса «Беларусь · Моладзь · Будучыня»: белая карточка с красно-зелёными полосами,
/// национальным орнаментом по краям и флагом.
class _BelarusRibbon extends StatelessWidget {
  const _BelarusRibbon();

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    final isLight = p.brightness == Brightness.light;
    final stripeRed = isLight ? const Color(0xFFCD2027) : const Color(0xFFE9757A);
    final stripeGreen = isLight ? const Color(0xFF088B44) : const Color(0xFF79C98E);
    final ornament = DecorationImage(
      image: const AssetImage('assets/images/belarus_ornament.png'),
      repeat: ImageRepeat.repeatY,
      fit: BoxFit.fitWidth,
      alignment: Alignment.topCenter,
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        final w = constraints.maxWidth;
        final compact = w < 380;
        final narrow = w < 560;
        final ornamentW = compact ? 18.0 : (narrow ? 34.0 : 46.0);
        final flagW = compact ? 49.0 : (narrow ? 62.0 : 76.0);
        final markW = flagW + (compact ? 12 : 20);
        Widget ornamentSide({required bool flipped}) {
          final box = DecoratedBox(
            decoration: BoxDecoration(
              color: const Color(0xFFFFFFFE),
              image: ornament,
            ),
          );
          final clipped = ClipRect(child: box);
          return SizedBox(width: ornamentW, child: flipped ? Transform.flip(flipX: true, child: clipped) : clipped);
        }

        return Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: p.surface,
            borderRadius: BorderRadius.circular(4),
            border: Border.all(color: p.primary.withValues(alpha: isDark ? 0.4 : 0.18)),
            boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 30, offset: const Offset(0, 10))],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Container(height: 5, color: stripeRed),
              ConstrainedBox(
                constraints: BoxConstraints(minHeight: narrow ? 94 : 108),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      ornamentSide(flipped: false),
                      Expanded(
                        child: Padding(
                          padding: EdgeInsets.symmetric(horizontal: compact ? 9 : 13, vertical: 9),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                'БЕЛАРУСЬ · МОЛАДЗЬ · БУДУЧЫНЯ',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: AppText.eyebrow(p).copyWith(
                                  fontSize: compact ? 9 : 10,
                                  letterSpacing: compact ? 0.45 : 1.0,
                                  color: stripeGreen,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'Работаем, учимся, создаём будущее вместе.',
                                style: AppText.title(p).copyWith(fontSize: compact ? 14 : 16, height: 1.25, fontWeight: FontWeight.w800, color: p.ink),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'Возможности для молодёжи — в каждом регионе страны',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: AppText.small(p).copyWith(fontSize: compact ? 10 : 11.5, height: 1.35, color: p.muted),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Container(
                        width: markW,
                        padding: EdgeInsets.symmetric(horizontal: compact ? 5 : 7),
                        decoration: BoxDecoration(border: Border(left: BorderSide(color: p.line))),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: <Widget>[
                            Container(
                              width: flagW,
                              height: flagW / 2,
                              decoration: BoxDecoration(
                                border: Border.all(color: Colors.black.withValues(alpha: 0.09)),
                              ),
                              child: Image.asset(
                                'assets/images/belarus_flag.webp',
                                fit: BoxFit.cover,
                                semanticLabel: 'Флаг Республики Беларусь',
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'БЕЛАРУСЬ',
                              maxLines: 1,
                              style: AppText.small(p).copyWith(
                                fontSize: compact ? 9 : 10,
                                fontWeight: FontWeight.w800,
                                letterSpacing: compact ? 0.6 : 1.2,
                                color: p.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      ornamentSide(flipped: true),
                    ],
                  ),
                ),
              ),
              Container(height: 5, color: stripeGreen),
            ],
          ),
        );
      },
    );
  }
}

class _SearchCard extends StatelessWidget {
  const _SearchCard({required this.controller, required this.onSubmit});

  final TextEditingController controller;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    final accent = isDark ? p.accent : p.primary;
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
      decoration: BoxDecoration(
        color: p.surface.withValues(alpha: 0.97),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: p.primary.withValues(alpha: isDark ? 0.38 : 0.25)),
        boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 34, offset: const Offset(0, 12))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            'ПОИСК',
            style: TextStyle(
              fontFamily: AppText.body,
              fontSize: 11,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.0,
              color: p.muted,
            ),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: controller,
            textInputAction: TextInputAction.search,
            maxLength: 60,
            onSubmitted: (_) => onSubmit(),
            decoration: InputDecoration(
              hintText: 'Название, организация или город',
              prefixIcon: Icon(Icons.search_rounded, size: 21, color: accent),
              counterText: '',
              filled: false,
              contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            height: 46,
            child: FilledButton(
              onPressed: onSubmit,
              style: FilledButton.styleFrom(
                minimumSize: const Size(double.infinity, 46),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                textStyle: const TextStyle(fontFamily: AppText.body, fontSize: 14, fontWeight: FontWeight.w800),
              ),
              child: const Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text('Показать'),
                  SizedBox(width: 10),
                  Text('→', style: TextStyle(fontSize: 18, height: 1)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatsStrip extends StatelessWidget {
  const _StatsStrip({required this.state});

  final AppState state;

  @override
  Widget build(BuildContext context) {
    final tiles = <(String, String)>[
      ('${state.openVacancies.length}', 'вакансий для подростков 14–18 лет'),
      ('${state.profiles.length}', 'направлений отрядов'),
      ('${state.detachmentVacancies.length}', 'вакансий в перечне отрядов'),
    ];
    return Row(
      children: <Widget>[
        for (var i = 0; i < tiles.length; i++) ...<Widget>[
          if (i > 0) const SizedBox(width: 8),
          Expanded(child: _StatTile(value: tiles[i].$1, label: tiles[i].$2)),
        ],
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = p.brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
      decoration: BoxDecoration(
        color: p.surface.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: p.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            value,
            style: TextStyle(fontFamily: AppText.display, fontSize: 23, height: 1.1, fontWeight: FontWeight.w800, color: isDark ? p.accent : p.primary),
          ),
          const SizedBox(height: 3),
          Text(label, style: AppText.small(p).copyWith(fontSize: 11, height: 1.3, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

class _DirectionsPreview extends StatelessWidget {
  const _DirectionsPreview({required this.profiles});

  final List<DetachmentProfile> profiles;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    if (profiles.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: Text('Направления появятся после обновления данных.', style: AppText.bodyText(p)),
      );
    }
    return SizedBox(
      height: 152,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        clipBehavior: Clip.none,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        itemCount: profiles.length,
        separatorBuilder: (_, _) => const SizedBox(width: 10),
        itemBuilder: (context, index) {
          final profile = profiles[index];
          final accent = profileAccent(p, profile.accent);
          return SizedBox(
            width: 196,
            child: SurfaceCard(
              padding: const EdgeInsets.all(14),
              radius: 15,
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ProfileScreen(profile: profile))),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(color: accent.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(11)),
                        child: Icon(profileIcon(profile.icon), size: 20, color: accent),
                      ),
                      const Spacer(),
                      Text(profile.count, style: TextStyle(fontFamily: AppText.display, fontSize: 15, fontWeight: FontWeight.w800, color: accent)),
                    ],
                  ),
                  const Spacer(),
                  Text(profile.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppText.title(p).copyWith(fontSize: 16)),
                  const SizedBox(height: 3),
                  Text(profile.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: AppText.small(p).copyWith(fontSize: 12, height: 1.3)),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Тёмно-зелёная полоса «Уверенный старт» с золотым кольцом и светлой кнопкой — как `.safety-band`.
class _SafetyBand extends StatelessWidget {
  const _SafetyBand({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    const gold = Color(0xFFD6B65C);
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
      decoration: BoxDecoration(
        color: const Color(0xFF286E44),
        borderRadius: BorderRadius.circular(18),
        boxShadow: <BoxShadow>[BoxShadow(color: const Color(0xFF1E5538).withValues(alpha: 0.22), blurRadius: 34, offset: const Offset(0, 14))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white.withValues(alpha: 0.3))),
                alignment: Alignment.center,
                child: const Icon(Icons.verified_user_outlined, color: gold, size: 26),
              ),
              const SizedBox(width: 13),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      'УВЕРЕННЫЙ СТАРТ',
                      style: AppText.eyebrow(p).copyWith(color: gold, fontSize: 10, letterSpacing: 1.1),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Узнай, что даёт студотряд',
                      style: AppText.h2(p).copyWith(color: Colors.white, fontSize: 20, height: 1.15, letterSpacing: -0.5),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Зарплата, налоговые льготы, гарантии и права участников.',
                      style: AppText.bodyText(p).copyWith(color: const Color(0xFFD8DFD8), fontSize: 12, height: 1.5),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 42,
            child: FilledButton(
              onPressed: onTap,
              style: FilledButton.styleFrom(
                backgroundColor: Colors.white,
                foregroundColor: const Color(0xFF202720),
                minimumSize: const Size(double.infinity, 42),
                padding: const EdgeInsets.symmetric(horizontal: 16),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                textStyle: const TextStyle(fontFamily: AppText.body, fontSize: 12.5, fontWeight: FontWeight.w800),
              ),
              child: const Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text('Преимущества'),
                  SizedBox(width: 10),
                  Text('→', style: TextStyle(fontSize: 18, height: 1)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _HomeFooter extends StatelessWidget {
  const _HomeFooter({required this.state});

  final AppState state;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final links = <(String, String)>[
      ('Государственный банк вакансий', 'https://gsz.gov.by/registration/vacancy-search/'),
      ('Временная занятость молодёжи', 'https://gsz.gov.by/registration/temporary-employment/young/'),
      ('Трудоустройство молодёжи · Минск БРСМ', 'https://minskbrsm.by/direction-info/2'),
      ('Сайт проекта', 'https://prostart-brsm.xyz/'),
    ];
    return Column(
      children: <Widget>[
        const BrandRow(logoSize: 44),
        const SizedBox(height: 12),
        Text(
          'Первый шаг к опыту — с вниманием к себе и своим правам. Концепция для молодёжи Беларуси.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(fontSize: 12.5, height: 1.5),
        ),
        const SizedBox(height: 12),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 14,
          runSpacing: 2,
          children: <Widget>[
            for (final link in links)
              InlineLink(
                label: link.$1,
                onTap: () => openHttp(context, link.$2, errorMessage: 'Не удалось открыть ссылку'),
              ),
          ],
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(color: p.surface.withValues(alpha: 0.9), borderRadius: BorderRadius.circular(999), border: Border.all(color: p.line)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Icon(state.syncError == null ? Icons.cloud_done_outlined : Icons.cloud_off_rounded, size: 15, color: state.syncError == null ? p.primary : p.goldText),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  'Данные сайта: обновлено ${state.lastSyncLabel}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.small(p).copyWith(fontSize: 12),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Text(
          '© ПРОСТАРТ · Концепция-прототип проекта «ПРОСТАРТ». Не является официальным сервисом БРСМ.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.4),
        ),
      ],
    );
  }
}
