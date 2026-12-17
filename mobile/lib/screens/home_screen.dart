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
import 'my_applications_screen.dart';
import 'profile_screen.dart';
import 'rights_screen.dart';

/// Главная: приветствие, карусель отрядов, поиск, направления, лента «В фокусе».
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
      child: RefreshIndicator(
        onRefresh: state.refresh,
        edgeOffset: 8,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(top: 4, bottom: 28),
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: _HomeTopBar(state: state),
            ),
            if (state.syncError != null)
              const Padding(
                padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: NoticeBanner(
                  title: 'Нет связи с сайтом',
                  text: 'Показаны сохранённые данные. Потяни список вниз, чтобы обновить.',
                  tone: NoticeTone.warning,
                  icon: Icons.cloud_off_rounded,
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 0),
              child: _HeroIntro(state: state),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 0),
              child: _HeroCarousel(items: state.gallery),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: _BelarusRibbon(),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
              child: _SearchCard(controller: _searchController, onSubmit: _submitSearch),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: _StatsStrip(state: state),
            ),
            const SizedBox(height: 26),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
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
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: NewsFeedSection(
                entries: state.newsFeed,
                onOpen: _openFeedEntry,
                maxVisible: 6,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: _SafetyBand(
                onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const RightsScreen())),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 28, 16, 0),
              child: _HomeFooter(state: state),
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeTopBar extends StatelessWidget {
  const _HomeTopBar({required this.state});

  final AppState state;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final count = state.applicationsCount;
    return Row(
      children: <Widget>[
        Expanded(
          child: BrandRow(onTap: () => state.setTabIndex(0)),
        ),
        IconButton(
          tooltip: isDark ? 'Включить светлую тему' : 'Включить тёмную тему',
          onPressed: () => state.setThemeMode(isDark ? ThemeMode.light : ThemeMode.dark),
          icon: Icon(isDark ? Icons.light_mode_rounded : Icons.dark_mode_rounded, color: p.ink),
        ),
        Stack(
          clipBehavior: Clip.none,
          children: <Widget>[
            IconButton(
              tooltip: 'Мои отклики',
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const MyApplicationsScreen())),
              icon: Icon(Icons.bookmark_border_rounded, color: p.ink),
            ),
            if (count > 0)
              Positioned(
                right: 2,
                top: 2,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 18),
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                  decoration: BoxDecoration(
                    color: Color(0xFFCD2027),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: p.bg, width: 2),
                  ),
                  child: Text(
                    count > 99 ? '99+' : '$count',
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontFamily: AppText.body, fontSize: 10, height: 1.3, fontWeight: FontWeight.w800, color: Colors.white),
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _HeroIntro extends StatelessWidget {
  const _HeroIntro({required this.state});

  final AppState state;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        const Eyebrow('Твой старт в работе'),
        const SizedBox(height: 12),
        Text.rich(
          TextSpan(
            children: <InlineSpan>[
              TextSpan(text: 'Первая работа.\n', style: AppText.h1(p)),
              TextSpan(
                text: 'С уверенностью.',
                style: AppText.h1(p).copyWith(color: p.brightness == Brightness.light ? p.accent : p.accent),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'Подработка, первый опыт и новые навыки — в одном месте. Начни с того, что тебе интересно.',
          style: AppText.bodyText(p).copyWith(fontSize: 15),
        ),
        const SizedBox(height: 14),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(color: p.greenSoft, borderRadius: BorderRadius.circular(11)),
              child: Icon(Icons.verified_user_outlined, size: 19, color: p.accent),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  'Изучай условия и задавай вопросы до отклика',
                  style: AppText.label(p).copyWith(fontSize: 13.5, fontWeight: FontWeight.w700, color: p.ink),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _HeroCarousel extends StatefulWidget {
  const _HeroCarousel({required this.items});

  final List<GalleryItem> items;

  @override
  State<_HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<_HeroCarousel> {
  final PageController _controller = PageController();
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
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _next() {
    if (!mounted || _paused || widget.items.length < 2 || !_controller.hasClients) return;
    final next = (_index + 1) % widget.items.length;
    _controller.animateToPage(next, duration: const Duration(milliseconds: 520), curve: Curves.easeOutCubic);
  }

  void _goTo(int index) {
    if (!_controller.hasClients) return;
    _controller.animateToPage(index, duration: const Duration(milliseconds: 380), curve: Curves.easeOutCubic);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final items = widget.items;
    if (items.isEmpty) return const SizedBox.shrink();
    final safeIndex = _index >= items.length ? 0 : _index;
    return Column(
      children: <Widget>[
        SizedBox(
          height: 238,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: Stack(
              children: <Widget>[
                PageView.builder(
                  controller: _controller,
                  itemCount: items.length,
                  onPageChanged: (index) => setState(() => _index = index),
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
                                Colors.black.withValues(alpha: 0.05),
                                Colors.black.withValues(alpha: 0.2),
                                Colors.black.withValues(alpha: 0.82),
                              ],
                              stops: const <double>[0, 0.42, 1],
                            ),
                          ),
                        ),
                        Positioned(
                          left: 16,
                          right: 16,
                          bottom: 14,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                item.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontFamily: AppText.display, fontSize: 17.5, height: 1.2, fontWeight: FontWeight.w800, color: Colors.white),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                item.kind,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontFamily: AppText.body, fontSize: 12, height: 1.3, fontWeight: FontWeight.w700, color: Color(0xFFD7F3DF)),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                [item.school, item.city].where((part) => part.isNotEmpty).join(' · '),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontFamily: AppText.body, fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w500, color: Colors.white.withValues(alpha: 0.82)),
                              ),
                            ],
                          ),
                        ),
                      ],
                    );
                  },
                ),
                if (items.length > 1)
                  Positioned(
                    right: 10,
                    top: 10,
                    child: Material(
                      color: Colors.black.withValues(alpha: 0.42),
                      shape: const CircleBorder(),
                      clipBehavior: Clip.antiAlias,
                      child: IconButton(
                        tooltip: _paused ? 'Продолжить смену фотографий' : 'Приостановить смену фотографий',
                        onPressed: () => setState(() => _paused = !_paused),
                        icon: Icon(_paused ? Icons.play_arrow_rounded : Icons.pause_rounded, color: Colors.white, size: 20),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
        if (items.length > 1) ...<Widget>[
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              for (var i = 0; i < items.length; i++)
                GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => _goTo(i),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 6),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 220),
                      width: i == safeIndex ? 22 : 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: i == safeIndex ? (p.brightness == Brightness.light ? p.primary : p.accent) : p.line,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}

class _BelarusRibbon extends StatelessWidget {
  const _BelarusRibbon();

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: p.greenSoft,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: p.accent.withValues(alpha: 0.22)),
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  'БЕЛАРУСЬ · МОЛОДЗЬ · БУДУЧЫНЯ',
                  style: AppText.eyebrow(p).copyWith(fontSize: 10.5, letterSpacing: 0.9),
                ),
                const SizedBox(height: 6),
                Text('Работаем, учимся, создаём будущее вместе.', style: AppText.title(p).copyWith(fontSize: 15.5)),
                const SizedBox(height: 4),
                Text('Возможности для молодёжи — в каждом регионе страны', style: AppText.small(p).copyWith(fontSize: 12)),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Column(
            children: <Widget>[
              Container(
                width: 46,
                height: 32,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(7), border: Border.all(color: Colors.white, width: 2), boxShadow: <BoxShadow>[BoxShadow(color: p.shadow, blurRadius: 8, offset: const Offset(0, 3))]),
                child: const ClipRRect(
                  borderRadius: BorderRadius.all(Radius.circular(5)),
                  child: RemoteImage(url: 'assets/belarus-flag.webp', semanticLabel: 'Флаг Республики Беларусь'),
                ),
              ),
              const SizedBox(height: 5),
              Text('БЕЛАРУСЬ', style: AppText.eyebrow(p).copyWith(fontSize: 9, letterSpacing: 0.7)),
            ],
          ),
        ],
      ),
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
    return SurfaceCard(
      padding: const EdgeInsets.all(14),
      radius: 22,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(Icons.travel_explore_rounded, size: 18, color: p.accent),
              const SizedBox(width: 8),
              Expanded(child: Text('Найди подходящую вакансию', style: AppText.title(p).copyWith(color: p.ink))),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: <Widget>[
              Expanded(
                child: TextField(
                  controller: controller,
                  textInputAction: TextInputAction.search,
                  maxLength: 60,
                  onSubmitted: (_) => onSubmit(),
                  decoration: const InputDecoration(
                    hintText: 'Название, организация или город',
                    prefixIcon: Icon(Icons.search_rounded, size: 21),
                    counterText: '',
                  ),
                ),
              ),
              const SizedBox(width: 10),
              SizedBox(
                width: 54,
                height: 54,
                child: FilledButton(
                  onPressed: onSubmit,
                  style: FilledButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(54, 54)),
                  child: const Icon(Icons.arrow_forward_rounded, size: 22),
                ),
              ),
            ],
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
      ('${state.openVacancies.length}', 'вакансий для подростков'),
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
    return SurfaceCard(
      padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
      radius: 16,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(value, style: TextStyle(fontFamily: AppText.display, fontSize: 23, height: 1.1, fontWeight: FontWeight.w800, color: p.brightness == Brightness.light ? p.primary : p.accent)),
          const SizedBox(height: 3),
          Text(label, style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.3, fontWeight: FontWeight.w600)),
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
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Text('Направления появятся после обновления данных.', style: AppText.bodyText(p)),
      );
    }
    return SizedBox(
      height: 150,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        clipBehavior: Clip.none,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: profiles.length,
        separatorBuilder: (_, _) => const SizedBox(width: 10),
        itemBuilder: (context, index) {
          final profile = profiles[index];
          final accent = profileAccent(p, profile.accent);
          return SizedBox(
            width: 196,
            child: SurfaceCard(
              padding: const EdgeInsets.all(14),
              radius: 20,
              shadow: false,
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ProfileScreen(profile: profile))),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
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

class _SafetyBand extends StatelessWidget {
  const _SafetyBand({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: brandGradient,
        borderRadius: BorderRadius.circular(24),
        boxShadow: <BoxShadow>[BoxShadow(color: const Color(0xFF0E3B20).withValues(alpha: 0.25), blurRadius: 24, offset: const Offset(0, 12))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(14)),
                child: const Icon(Icons.verified_user_rounded, color: Colors.white, size: 24),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const Eyebrow('Уверенный старт', onDark: true),
                    const SizedBox(height: 6),
                    Text(
                      'Узнай, что даёт студотряд',
                      style: AppText.h2(p).copyWith(color: Colors.white, fontSize: 21),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            'Зарплата, налоговые льготы, гарантии и права участников.',
            style: AppText.bodyText(p).copyWith(color: Colors.white.withValues(alpha: 0.86), fontSize: 13.5),
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: onTap,
            style: FilledButton.styleFrom(
              backgroundColor: Colors.white,
              foregroundColor: const Color(0xFF176A3A),
              minimumSize: const Size(0, 46),
              padding: const EdgeInsets.symmetric(horizontal: 18),
              textStyle: const TextStyle(fontFamily: AppText.body, fontSize: 14, fontWeight: FontWeight.w800),
            ),
            child: const Text('Преимущества  →'),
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
        const BrandRow(logoSize: 32),
        const SizedBox(height: 10),
        Text(
          'Первый шаг к опыту — с вниманием к себе и своим правам. Концепция для молодёжи Беларуси.',
          textAlign: TextAlign.center,
          style: AppText.small(p).copyWith(height: 1.45),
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
          decoration: BoxDecoration(color: p.surfaceSoft, borderRadius: BorderRadius.circular(999)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Icon(state.syncError == null ? Icons.cloud_done_outlined : Icons.cloud_off_rounded, size: 15, color: p.muted),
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
