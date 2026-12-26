import 'package:material_ui/material_ui.dart';

import '../data/api_service.dart';
import '../models.dart';
import '../responsive.dart';
import '../theme.dart';
import 'common.dart';

/// Открывает шторку «Спросить у ИИ»: запрос к /api/ai/explain и показ пояснения.
Future<void> showAiSheet(BuildContext context, {required String title, String category = ''}) {
  final api = AppScope.read(context).api;
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    constraints: const BoxConstraints(maxWidth: 680),
    builder: (sheetContext) => _AiSheet(api: api, title: title, category: category),
  );
}

class _AiSheet extends StatefulWidget {
  const _AiSheet({required this.api, required this.title, required this.category});

  final ProstartApi api;
  final String title;
  final String category;

  @override
  State<_AiSheet> createState() => _AiSheetState();
}

class _AiSheetState extends State<_AiSheet> {
  bool _loading = true;
  AiAnswer? _answer;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final answer = await widget.api.explain(title: widget.title, category: widget.category);
      if (!mounted) return;
      setState(() {
        _answer = answer;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error is ApiException ? error.message : 'Не удалось связаться с сервером. Попробуй позже.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final media = MediaQuery.of(context);
    final pad = context.fluidSize(16, 26);
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.8),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(pad, 4, pad, 20 + media.viewInsets.bottom + media.padding.bottom * 0.2),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(color: p.greenSoft, shape: BoxShape.circle),
                  child: Icon(Icons.auto_awesome_rounded, color: p.accent, size: 22),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Eyebrow('Спросить у ИИ'),
                      const SizedBox(height: 4),
                      Text(widget.title, style: AppText.h3(p)),
                      if (widget.category.isNotEmpty) Text(widget.category, style: AppText.small(p)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            if (_loading)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Row(
                  children: <Widget>[
                    const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)),
                    const SizedBox(width: 12),
                    Text('ИИ думает…', style: AppText.bodyText(p)),
                  ],
                ),
              )
            else if (_error != null) ...<Widget>[
              NoticeBanner(
                title: 'Не получилось',
                text: _error!,
                tone: NoticeTone.danger,
                icon: Icons.cloud_off_rounded,
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _load,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('Попробовать ещё раз'),
              ),
            ] else if (_answer != null) ...<Widget>[
              for (final paragraph in _answer!.text.split(RegExp(r'\n+')).where((line) => line.trim().isNotEmpty))
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Text(paragraph.trim(), style: AppText.bodyText(p).copyWith(fontSize: 14.5, height: 1.55, color: p.ink)),
                ),
              const SizedBox(height: 4),
              Text(
                _answer!.isManual
                    ? 'Пояснение проверено модератором. Условия работы уточняй у организатора.'
                    : 'Пояснение подготовлено ИИ и может содержать неточности. Условия работы уточняй у организатора.',
                style: AppText.small(p).copyWith(fontSize: 12),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
