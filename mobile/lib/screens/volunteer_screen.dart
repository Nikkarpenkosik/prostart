import 'package:material_ui/material_ui.dart';

import '../logic.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';

/// Вкладка «Волонтёры»: отряды и актуальные наборы организаций.
class VolunteerScreen extends StatefulWidget {
  const VolunteerScreen({super.key});

  @override
  State<VolunteerScreen> createState() => _VolunteerScreenState();
}

class _VolunteerScreenState extends State<VolunteerScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 2, vsync: this);

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final squads = state.volunteers;
    final campaigns = state.campaigns;

    return SafeArea(
      bottom: false,
      child: Column(
        children: <Widget>[
          Expanded(
            child: RefreshIndicator(
              onRefresh: state.refresh,
              edgeOffset: 8,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: context.pagePadding(top: 8, bottom: 20),
                children: <Widget>[
                  const SubpageHero(
                    eyebrow: 'Волонтёрское движение',
                    title: 'Волонтёрские',
                    titleAccent: 'отряды',
                    text: 'Молодёжь колледжей и вузов по всей Беларуси помогает детям, пожилым людям и тем, кому нужна поддержка.',
                    icon: Icons.volunteer_activism_rounded,
                  ),
                  const SizedBox(height: 18),
                  _MissionPanel(),
                  const SizedBox(height: 14),
                  const _VolunteerStats(),
                  const SizedBox(height: 10),
                  Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: <Widget>[
                      Text(
                        'Данные по Республике Беларусь: ',
                        style: AppText.small(p).copyWith(fontSize: 12),
                      ),
                      InlineLink(
                        label: 'БелТА, 04.12.2025',
                        onTap: () => openHttp(
                          context,
                          'https://belta.by/society/view/v-belarusi-okolo-70-tys-molodyh-volonterov-okazyvajut-pomosch-po-raznym-napravlenijam-752412-2025/',
                          errorMessage: 'Не удалось открыть источник',
                        ),
                      ),
                      Text(
                        '. Ниже — примеры отрядов Гомеля и области; список пополняется отрядами со всей страны.',
                        style: AppText.small(p).copyWith(fontSize: 12),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          // Закреплённые вкладки «Отряды» / «Наборы» с независимым содержимым.
          Container(
            decoration: BoxDecoration(
              color: p.surface,
              border: Border(top: BorderSide(color: p.line)),
            ),
            child: TabBar(
              controller: _tabs,
              tabs: <Widget>[
                Tab(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        const Icon(Icons.groups_2_outlined, size: 18),
                        const SizedBox(width: 7),
                        Text('Отряды (${squads.length})'),
                      ],
                    ),
                  ),
                ),
                Tab(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        const Icon(Icons.campaign_outlined, size: 18),
                        const SizedBox(width: 7),
                        Text('Наборы (${campaigns.length})'),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabs,
              children: <Widget>[
                _SquadsTab(
                  squads: squads,
                  onRefresh: state.refresh,
                  accentFg: accentFg,
                ),
                _CampaignsTab(campaigns: campaigns, onRefresh: state.refresh),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MissionPanel extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final items = <String>[
      'поддержка детей-сирот, детей с особенностями развития и многодетных семей;',
      'помощь пациентам больниц, пожилым людям и людям с инвалидностью;',
      'сопровождение благотворительных инициатив и сборов помощи;',
      'развитие добровольчества, милосердия и гражданской ответственности.',
    ];
    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      radius: 22,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text('Чем занимаются волонтёры', style: AppText.h3(p)),
          const SizedBox(height: 12),
          for (final item in items) BulletItem(item),
        ],
      ),
    );
  }
}

class _VolunteerStats extends StatelessWidget {
  const _VolunteerStats();

  @override
  Widget build(BuildContext context) {
    final tiles = <(String, String)>[
      ('≈70 000', 'молодых волонтёров по всей Беларуси · БелТА, 04.12.2025'),
      (
        'Вся страна',
        'движение охватывает практически все регионы · БелТА, 04.12.2025',
      ),
    ];
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 360) {
          return Column(
            children: <Widget>[
              for (var i = 0; i < tiles.length; i++) ...<Widget>[
                if (i > 0) const SizedBox(height: 8),
                _StatTileInline(value: tiles[i].$1, label: tiles[i].$2),
              ],
            ],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            for (var i = 0; i < tiles.length; i++) ...<Widget>[
              if (i > 0) const SizedBox(width: 8),
              Expanded(
                child: _StatTileInline(value: tiles[i].$1, label: tiles[i].$2),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _StatTileInline extends StatelessWidget {
  const _StatTileInline({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    return SurfaceCard(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
      radius: 16,
      shadow: false,
      color: p.greenSoft,
      borderColor: p.accent.withValues(alpha: 0.2),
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
          Text(
            label,
            style: AppText.small(p).copyWith(
              fontSize: 11.5,
              height: 1.35,
              fontWeight: FontWeight.w600,
              color: p.inkSoft,
            ),
          ),
        ],
      ),
    );
  }
}

class _SquadsTab extends StatelessWidget {
  const _SquadsTab({
    required this.squads,
    required this.onRefresh,
    required this.accentFg,
  });

  final List<VolunteerSquad> squads;
  final Future<void> Function() onRefresh;
  final Color accentFg;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    if (squads.isEmpty) {
      return const EmptyState(
        icon: Icons.groups_2_outlined,
        title: 'Отряды пока не добавлены',
        text: 'Список пополняется отрядами со всей страны. Потяни вниз, чтобы обновить данные.',
      );
    }
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView.builder(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: context.pagePadding(top: 16, bottom: 24),
        itemCount: squads.length,
        itemBuilder: (context, index) {
          final squad = squads[index];
          return Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: SurfaceCard(
              padding: const EdgeInsets.all(16),
              radius: 22,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: p.greenSoft,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          squad.abbr,
                          style: AppText.label(p).copyWith(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: accentFg,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: Pill(
                            squad.city.isEmpty ? 'Беларусь' : squad.city,
                            icon: Icons.place_outlined,
                            background: p.surfaceSoft,
                            foreground: p.inkSoft,
                            fontSize: 11.5,
                          ),
                        ),
                      ),
                      if (squad.count > 0)
                        Padding(
                          padding: const EdgeInsets.only(left: 8),
                          child: Text(
                            '${squad.count} ${plural(squad.count, const <String>['волонтёр', 'волонтёра', 'волонтёров'])}',
                            style: AppText.small(p).copyWith(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: p.inkSoft,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(
                    squad.title,
                    style: AppText.h3(p).copyWith(fontSize: 18),
                  ),
                  if (squad.school.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 4),
                    Text(
                      squad.school,
                      style: AppText.bodyText(p).copyWith(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: p.ink,
                      ),
                    ),
                  ],
                  if (squad.description.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 8),
                    Text(
                      squad.description,
                      style: AppText.bodyText(p).copyWith(fontSize: 13.5),
                    ),
                  ],
                  if (squad.photos.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 12),
                    SizedBox(
                      height: 118,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        clipBehavior: Clip.none,
                        itemCount: squad.photos.length,
                        separatorBuilder: (_, _) => const SizedBox(width: 8),
                        itemBuilder: (context, i) => GestureDetector(
                          onTap: () => showImageLightbox(
                            context,
                            url: squad.photos[i],
                            title: squad.title,
                          ),
                          child: RemoteImage(
                            url: squad.photos[i],
                            width: 170,
                            height: 118,
                            radius: 14,
                            semanticLabel: '${squad.title}, фото ${i + 1}',
                          ),
                        ),
                      ),
                    ),
                  ],
                  if (squad.actions.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 12),
                    for (final action in squad.actions)
                      _ActionCard(action: action),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({required this.action});

  final VolunteerAction action;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final link = safeHttpUrl(action.link);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: p.surfaceSoft,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: p.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            action.tag,
            style: AppText.eyebrow(p)
                .copyWith(fontSize: 10, letterSpacing: 0.9, color: accentFg),
          ),
          const SizedBox(height: 5),
          Text(action.title, style: AppText.title(p).copyWith(fontSize: 14.5)),
          if (action.text.isNotEmpty) ...<Widget>[
            const SizedBox(height: 4),
            Text(
              action.text,
              style: AppText.bodyText(p).copyWith(fontSize: 13),
            ),
          ],
          if (link.isNotEmpty) ...<Widget>[
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerLeft,
              child: InlineLink(
                label: action.linkText.isNotEmpty
                    ? action.linkText
                    : 'Первоисточник',
                onTap: () => openHttp(
                  context,
                  link,
                  errorMessage: 'Не удалось открыть источник',
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _CampaignsTab extends StatelessWidget {
  const _CampaignsTab({required this.campaigns, required this.onRefresh});

  final List<VolunteerCampaign> campaigns;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final top = <Widget>[
      NoticeBanner(
        title: 'Проверенный источник',
        text: 'Мы публикуем только сведения из объявления организации. Сроки, требования и порядок вступления не добавляем от себя.',
      ),
    ];
    if (campaigns.isEmpty) {
      return RefreshIndicator(
        onRefresh: onRefresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: context.pagePadding(top: 16, bottom: 24),
          children: <Widget>[
            ...top,
            const EmptyState(
              icon: Icons.campaign_outlined,
              title: 'Актуальных наборов пока нет',
              text: 'Как только организация объявит набор волонтёров, он появится здесь.',
            ),
          ],
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: context.pagePadding(top: 16, bottom: 24),
        children: <Widget>[
          ...top,
          const SizedBox(height: 14),
          for (final campaign in campaigns)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: _CampaignCard(campaign: campaign),
            ),
          Text(
            'Условия участия и контакты проверяй по ссылке на первоисточник.',
            style: AppText.small(p).copyWith(fontSize: 12, height: 1.4),
          ),
        ],
      ),
    );
  }
}

class _CampaignCard extends StatelessWidget {
  const _CampaignCard({required this.campaign});

  final VolunteerCampaign campaign;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final source = safeHttpUrl(campaign.source);
    final phone = telUri(campaign.phone);
    return SurfaceCard(
      padding: EdgeInsets.zero,
      radius: 22,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (campaign.image.isNotEmpty)
            GestureDetector(
              onTap: () => showImageLightbox(
                context,
                url: campaign.image,
                title: campaign.title,
                caption: campaign.organization,
              ),
              child: RemoteImage(
                url: campaign.image,
                height: 190,
                width: double.infinity,
                radius: 0,
                semanticLabel: campaign.title,
              ),
            ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    Pill(
                      'Актуальный набор',
                      background: p.greenSoft,
                      foreground: accentFg,
                      fontSize: 11.5,
                    ),
                    if (campaign.city.isNotEmpty)
                      Pill(
                        campaign.city,
                        icon: Icons.place_outlined,
                        background: p.surfaceSoft,
                        foreground: p.inkSoft,
                        fontSize: 11.5,
                      ),
                  ],
                ),
                const SizedBox(height: 11),
                Text(
                  campaign.title,
                  style: AppText.h3(p).copyWith(fontSize: 18),
                ),
                const SizedBox(height: 5),
                Text(
                  campaign.organization,
                  style: AppText.bodyText(p).copyWith(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: p.ink,
                  ),
                ),
                if (campaign.description.isNotEmpty) ...<Widget>[
                  const SizedBox(height: 8),
                  Text(
                    campaign.description,
                    style: AppText.bodyText(p).copyWith(fontSize: 13.5),
                  ),
                ],
                if (campaign.benefits.isNotEmpty) ...<Widget>[
                  const SizedBox(height: 12),
                  Text(
                    'Что получит волонтёр',
                    style: AppText.label(p)
                        .copyWith(fontWeight: FontWeight.w700, color: p.ink),
                  ),
                  const SizedBox(height: 8),
                  for (final benefit in campaign.benefits) BulletItem(benefit),
                ],
                const SizedBox(height: 10),
                if (phone != null) ...<Widget>[
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      onPressed: () => openExternal(
                        context,
                        phone,
                        errorMessage: 'Не удалось запустить звонок',
                      ),
                      icon: const Icon(Icons.phone_outlined, size: 18),
                      label: Text('Позвонить: ${campaign.phone}'),
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                if (source.isNotEmpty) ...<Widget>[
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: () => openHttp(
                        context,
                        source,
                        errorMessage: 'Не удалось открыть первоисточник',
                      ),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(double.infinity, 48),
                      ),
                      icon: const Icon(Icons.north_east_rounded, size: 18),
                      label: const Text('Открыть первоисточник'),
                    ),
                  ),
                  const SizedBox(height: 6),
                ],
                Text(
                  'Сведения из объявления организации. Условия участия уточняй по указанному контакту.',
                  style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.4),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
