import 'package:material_ui/material_ui.dart';

import '../data/api_service.dart';
import '../logic.dart';
import '../responsive.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';

/// Форма «Предложить возможность»: заявка от организации уходит на проверку модератору.
class SubmitScreen extends StatefulWidget {
  const SubmitScreen({super.key});

  @override
  State<SubmitScreen> createState() => _SubmitScreenState();
}

class _SubmitScreenState extends State<SubmitScreen> {
  static const List<String> _categories = <String>[
    'Первая работа',
    'Стажировки',
    'Подработка',
    'IT и цифровые профессии',
    'Работа без опыта',
    'Студенческие отряды',
    'Волонтёрство',
  ];

  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _title = TextEditingController();
  final TextEditingController _employer = TextEditingController();
  final TextEditingController _city = TextEditingController();
  final TextEditingController _sphere = TextEditingController();
  final TextEditingController _pay = TextEditingController();
  final TextEditingController _schedule = TextEditingController();
  final TextEditingController _gszUrl = TextEditingController();
  final TextEditingController _description = TextEditingController();

  String _offerType = 'vacancy';
  String? _category;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    for (final controller in <TextEditingController>[_title, _employer, _city, _sphere, _pay, _schedule, _gszUrl, _description]) {
      controller.dispose();
    }
    super.dispose();
  }

  String? _required(String? value, String label, int maxLength) {
    final text = (value ?? '').trim();
    if (text.isEmpty) return '$label: обязательное поле';
    if (text.length > maxLength) return '$label: не больше $maxLength символов';
    return null;
  }

  String? _optional(String? value, String label, int maxLength) {
    final text = (value ?? '').trim();
    if (text.length > maxLength) return '$label: не больше $maxLength символов';
    return null;
  }

  String? _validateGsz(String? value) {
    final text = (value ?? '').trim();
    if (text.isEmpty) {
      return _offerType == 'vacancy' ? 'Для обычной вакансии нужна ссылка на запись в банке вакансий ГСЗ' : null;
    }
    if (!isValidGszUrl(text)) return 'Ссылка должна вести на https://gsz.gov.by/…';
    return null;
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() => _error = null);
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_category == null) return;
    setState(() => _submitting = true);
    final api = AppScope.read(context).api;
    final fields = <String, String>{
      'title': _title.text.trim(),
      'employer': _employer.text.trim(),
      'city': _city.text.trim(),
      'catalogCategory': _category!,
      'sphere': _sphere.text.trim(),
      'offerType': _offerType,
      'pay': _pay.text.trim(),
      'schedule': _schedule.text.trim(),
      'gszUrl': _gszUrl.text.trim(),
      'description': _description.text.trim(),
      'website': '',
    };
    try {
      await api.submitOpportunity(fields);
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = null;
        for (final controller in <TextEditingController>[_title, _employer, _city, _sphere, _pay, _schedule, _gszUrl, _description]) {
          controller.clear();
        }
        _offerType = 'vacancy';
        _category = null;
      });
      _formKey.currentState?.reset();
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) {
          final p = dialogContext.palette;
          return AlertDialog(
            icon: Icon(Icons.mark_email_read_outlined, color: p.brightness == Brightness.light ? p.primary : p.accent, size: 34),
            title: const Text('Заявка отправлена'),
            content: Text(
              'Предложение уйдёт на проверку модератору. Оно появится в каталоге только после одобрения и сверки с источником. Спасибо!',
              style: AppText.bodyText(p).copyWith(fontSize: 14),
            ),
            actions: <Widget>[
              FilledButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: const Text('Понятно'),
              ),
            ],
          );
        },
      );
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = error is ApiException ? error.message : 'Не удалось отправить заявку. Попробуй позже.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    return Scaffold(
      appBar: AppBar(title: const Text('Организациям')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: AppLayout.maxArticleWidth),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Для организаций и партнёров',
            title: 'Предложить',
            titleAccent: 'возможность',
            text: 'Вакансия, стажировка, студенческий отряд или волонтёрская инициатива — на проверку.',
            icon: Icons.add_business_rounded,
          ),
          const SizedBox(height: 16),
          const NoticeBanner(
            title: 'Проверка модератором',
            text: 'Предложение не появится в каталоге автоматически: его проверяет модератор. Обычные вакансии сверяются с банком вакансий ГСЗ.',
            tone: NoticeTone.warning,
            icon: Icons.shield_outlined,
          ),
          const SizedBox(height: 16),
          SurfaceCard(
            padding: const EdgeInsets.all(16),
            radius: 22,
            child: Form(
              key: _formKey,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const Eyebrow('Для работодателей'),
                  const SizedBox(height: 8),
                  Text('Добавить предложение на проверку', style: AppText.h2(p).copyWith(fontSize: 21)),
                  const SizedBox(height: 6),
                  Text('Заполни карточку от имени организации — заявка уйдёт на проверку.', style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
                  const SizedBox(height: 18),
                  if (_error != null) ...<Widget>[
                    NoticeBanner(
                      title: 'Не удалось отправить',
                      text: _error!,
                      tone: NoticeTone.danger,
                      icon: Icons.error_outline_rounded,
                    ),
                    const SizedBox(height: 14),
                  ],
                  _FieldLabel('Название предложения *'),
                  TextFormField(
                    key: const Key('submit-title'),
                    controller: _title,
                    maxLength: 100,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Например, помощник в библиотеке', counterText: ''),
                    validator: (value) => _required(value, 'Название', 100),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Организация / работодатель *'),
                  TextFormField(
                    key: const Key('submit-employer'),
                    controller: _employer,
                    maxLength: 100,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Полное название организации', counterText: ''),
                    validator: (value) => _required(value, 'Организация', 100),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Город *'),
                  TextFormField(
                    key: const Key('submit-city'),
                    controller: _city,
                    maxLength: 60,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Например, Минск', counterText: ''),
                    validator: (value) => _required(value, 'Город', 60),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Категория каталога *'),
                  DropdownButtonFormField<String>(
                    key: const Key('submit-category'),
                    initialValue: _category,
                    isExpanded: true,
                    decoration: const InputDecoration(hintText: 'Выбери категорию'),
                    items: <DropdownMenuItem<String>>[
                      for (final category in _categories)
                        DropdownMenuItem<String>(value: category, child: Text(category)),
                    ],
                    onChanged: _submitting ? null : (value) => setState(() => _category = value),
                    validator: (value) => value == null ? 'Категория: выбери значение из списка' : null,
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Сфера / направление'),
                  TextFormField(
                    controller: _sphere,
                    maxLength: 60,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Например, сервис, IT, культура', counterText: ''),
                    validator: (value) => _optional(value, 'Сфера', 60),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Тип предложения *'),
                  DropdownButtonFormField<String>(
                    initialValue: _offerType,
                    isExpanded: true,
                    decoration: const InputDecoration(),
                    items: const <DropdownMenuItem<String>>[
                      DropdownMenuItem<String>(value: 'vacancy', child: Text('Обычная вакансия (ссылка ГСЗ обязательна)')),
                      DropdownMenuItem<String>(value: 'opportunity', child: Text('Программа / студотряд / стажировка / волонтёрство')),
                    ],
                    onChanged: _submitting
                        ? null
                        : (value) => setState(() {
                              _offerType = value ?? 'vacancy';
                              _formKey.currentState?.validate();
                            }),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Оплата / условия *'),
                  TextFormField(
                    key: const Key('submit-pay'),
                    controller: _pay,
                    maxLength: 80,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Например, по условиям организатора', counterText: ''),
                    validator: (value) => _required(value, 'Оплата / условия', 80),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('График / длительность'),
                  TextFormField(
                    controller: _schedule,
                    maxLength: 80,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(hintText: 'Например, по согласованию', counterText: ''),
                    validator: (value) => _optional(value, 'График / длительность', 80),
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel(_offerType == 'vacancy' ? 'Ссылка на запись ГСЗ *' : 'Ссылка на запись ГСЗ (если есть)'),
                  TextFormField(
                    key: const Key('submit-gsz'),
                    controller: _gszUrl,
                    keyboardType: TextInputType.url,
                    textInputAction: TextInputAction.next,
                    autofillHints: const <String>[AutofillHints.url],
                    decoration: const InputDecoration(hintText: 'https://gsz.gov.by/registration/...'),
                    validator: _validateGsz,
                  ),
                  const SizedBox(height: 14),
                  _FieldLabel('Описание и условия *'),
                  TextFormField(
                    key: const Key('submit-description'),
                    controller: _description,
                    maxLines: 5,
                    minLines: 4,
                    maxLength: 1200,
                    textInputAction: TextInputAction.newline,
                    decoration: const InputDecoration(
                      hintText: 'Обязанности, требования, формат участия и важные условия',
                      counterText: '',
                      alignLabelWithHint: true,
                    ),
                    validator: (value) => _required(value, 'Описание и условия', 1200),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Не указывай персональные данные. Для обычной вакансии нужна ссылка на запись в банке вакансий ГСЗ.',
                    style: AppText.small(p).copyWith(fontSize: 12, height: 1.4),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      key: const Key('submit-button'),
                      onPressed: _submitting ? null : _submit,
                      icon: _submitting
                          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white))
                          : Icon(Icons.send_rounded, size: 18, color: isLight ? Colors.white : Colors.white),
                      label: Text(_submitting ? 'Отправляем…' : 'Отправить на проверку'),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Заявка сохраняется на сервере сайта и проходит модерацию. Мы не публикуем контактные данные и не передаём информацию третьим лицам.',
            style: AppText.small(p).copyWith(fontSize: 12, height: 1.45),
          ),
        ],
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(text, style: AppText.label(p).copyWith(fontSize: 13, fontWeight: FontWeight.w700, color: p.ink)),
    );
  }
}
