import 'package:material_ui/material_ui.dart';

import '../data/api_service.dart';
import '../logic.dart';
import '../models.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';

/// Экран «Нормативная база»: документы с PDF-сканами и ссылки на законодательство.
class DocumentsScreen extends StatelessWidget {
  const DocumentsScreen({super.key});

  static const List<(String, String)> _laws = <(String, String)>[
    ('Закон «О занятости населения» № 36-З от 11.10.2024', 'https://faolex.fao.org/docs/pdf/blr233799.pdf'),
    ('Налоговый кодекс, ст. 208 — доходы, освобождаемые от подоходного налога', 'https://avcd.by/book/statja-208-dohody-osvobozhdaemye-ot-podohodnogo-naloga-s-fizicheskih-lic/'),
    ('Временная занятость школьников и студентов — ГСЗ', 'https://gsz.gov.by/registration/temporary-employment/young/'),
  ];

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final documents = state.documents;
    return Scaffold(
      appBar: AppBar(title: const Text('Нормативная база')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Правила и документы',
            title: 'Нормативная',
            titleAccent: 'база',
            text: 'Нормативные документы, постановления, указы и ссылки на законодательство, определяющие порядок организации и деятельности студенческих отрядов в Республике Беларусь.',
            icon: Icons.menu_book_rounded,
          ),
          const SizedBox(height: 18),
          if (documents.isEmpty)
            const EmptyState(
              icon: Icons.description_outlined,
              title: 'Документы пока не загружены',
              text: 'Потяни вниз на главной, чтобы обновить данные с сайта.',
            )
          else
            for (final document in documents)
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: _DocumentCard(document: document),
              ),
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            radius: 22,
            shadow: false,
            color: p.tint,
            borderColor: p.gold.withValues(alpha: 0.3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Eyebrow('Ссылки на законодательство', color: Color(0xFF806017)),
                const SizedBox(height: 8),
                Text('Законы и кодексы', style: AppText.h3(p).copyWith(fontSize: 18)),
                const SizedBox(height: 12),
                for (final law in _laws) ...<Widget>[
                  InkWell(
                    onTap: () => openHttp(context, law.$2, errorMessage: 'Не удалось открыть источник'),
                    borderRadius: BorderRadius.circular(10),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 7),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          const Padding(
                            padding: EdgeInsets.only(top: 2),
                            child: Icon(Icons.gavel_rounded, size: 16, color: Color(0xFF806017)),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '${law.$1} ↗',
                              style: AppText.label(p).copyWith(
                                    color: p.brightness == Brightness.light ? const Color(0xFF806017) : p.gold,
                                    height: 1.4,
                                    decoration: TextDecoration.underline,
                                    decorationColor: p.gold.withValues(alpha: 0.5),
                                  ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Сканы — справочные копии: Указ № 58 в редакции по Указу от 25.10.2022 № 381, Инструкция № 60 на 02.03.2015, постановление № 329 от 12.10.2022. Актуальную редакцию проверяй на Национальном правовом Интернет-портале.',
            style: AppText.small(p).copyWith(fontSize: 12, height: 1.45),
          ),
        ],
      ),
    );
  }
}

class _DocumentCard extends StatelessWidget {
  const _DocumentCard({required this.document});

  final DocumentItem document;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final file = safeHttpUrl(siteAssetUrl(document.file));
    final link = safeHttpUrl(document.link);
    final preview = document.preview.isNotEmpty ? siteAssetUrl(document.preview) : '';

    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      radius: 22,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              Pill(document.label, background: p.goldSoft, foreground: p.goldText, fontSize: 10.5),
            ],
          ),
          if (preview.isNotEmpty) ...<Widget>[
            const SizedBox(height: 12),
            GestureDetector(
              onTap: () => showImageLightbox(context, url: preview, title: document.title, caption: 'Скан документа · ${document.label}'),
              child: Stack(
                children: <Widget>[
                  RemoteImage(url: preview, height: 190, width: double.infinity, radius: 16, fit: BoxFit.cover, semanticLabel: 'Скан: ${document.title}'),
                  Positioned(
                    right: 10,
                    bottom: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.62),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Icon(Icons.zoom_in_rounded, size: 15, color: Colors.white),
                          SizedBox(width: 4),
                          Text('Увеличить скан', style: TextStyle(fontFamily: AppText.body, fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white)),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          Text(document.title, style: AppText.h3(p).copyWith(fontSize: 17)),
          const SizedBox(height: 6),
          Text(document.description, style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.5)),
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            runSpacing: 8,
            children: <Widget>[
              if (file.isNotEmpty)
                FilledButton.icon(
                  onPressed: () => openHttp(context, file, errorMessage: 'Не удалось открыть PDF'),
                  style: FilledButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 16)),
                  icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                  label: const Text('Открыть PDF'),
                ),
              if (link.isNotEmpty)
                OutlinedButton.icon(
                  onPressed: () => openHttp(context, link, errorMessage: 'Не удалось открыть источник'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 16)),
                  icon: Icon(Icons.north_east_rounded, size: 17, color: accentFg),
                  label: Text(document.linkText.isNotEmpty ? document.linkText : 'Источник'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
