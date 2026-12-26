import 'package:material_ui/material_ui.dart';

import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';

/// Экран «О приложении»: назначение, источники данных, офлайн-режим и правовая оговорка.
class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  static const String appVersion = '1.0.0';

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final facts = <(IconData, String, String)>[
      (
        Icons.offline_bolt_outlined,
        'Работает без интернета',
        'Вакансии, отряды и справочные разделы сохраняются на устройстве. При связи приложение обновляет данные с сайта.',
      ),
      (
        Icons.verified_outlined,
        'Только проверенные предложения',
        'Обычные вакансии сверяются с государственным банком вакансий ГСЗ (gsz.gov.by), предложения организаций публикуются после проверки модератором.',
      ),
      (
        Icons.privacy_tip_outlined,
        'Без персональных данных',
        'Регистрации нет. Список «Мои отклики» и настройки темы хранятся только на этом устройстве.',
      ),
      (
        Icons.phone_iphone_rounded,
        'Одно приложение для Android и iOS',
        'Написано на Dart и Flutter, повторяет разделы и фирменный стиль сайта prostart-brsm.xyz.',
      ),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('О приложении')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: 940),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'ПРОСТАРТ · возможности рядом',
            title: 'О',
            titleAccent: 'приложении',
            text: 'Мобильная версия сайта «ПРОСТАРТ»: вакансии для подростков 14–18 лет, студенческие отряды, волонтёрство и полезные знания о правах.',
            icon: Icons.phone_iphone_rounded,
          ),
          const SizedBox(height: 18),
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            radius: 22,
            shadow: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    const AppLogo(size: 54),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text('ПРОСТАРТ', style: AppText.h2(p).copyWith(fontSize: 22)),
                          const SizedBox(height: 2),
                          Text('возможности рядом', style: AppText.small(p).copyWith(fontSize: 13)),
                          const SizedBox(height: 4),
                          Text(
                            'Версия $appVersion',
                            style: AppText.label(p).copyWith(fontSize: 12.5, color: p.brightness == Brightness.light ? p.primary : p.accent),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(
                  '«ПРОСТАРТ» помогает подросткам сделать первый шаг к работе: найти реальные предложения, понять условия, узнать о студенческих отрядах и волонтёрстве, а также разобраться в правах и гарантиях.',
                  style: AppText.bodyText(p).copyWith(fontSize: 13.5),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          for (final fact in facts)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: SurfaceCard(
                padding: const EdgeInsets.all(15),
                radius: 18,
                shadow: false,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(color: p.greenSoft, borderRadius: BorderRadius.circular(12)),
                      child: Icon(fact.$1, size: 20, color: p.brightness == Brightness.light ? p.primary : p.accent),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(fact.$2, style: AppText.title(p).copyWith(fontSize: 15)),
                          const SizedBox(height: 3),
                          Text(fact.$3, style: AppText.bodyText(p).copyWith(fontSize: 13, height: 1.45)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 10),
          SurfaceCard(
            padding: const EdgeInsets.all(16),
            radius: 20,
            shadow: false,
            color: p.surfaceSoft,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text('Данные', style: AppText.title(p).copyWith(fontSize: 15)),
                const SizedBox(height: 8),
                _DataRow(label: 'Сайт проекта', value: 'prostart-brsm.xyz'),
                _DataRow(label: 'Последнее обновление', value: state.lastSyncLabel),
                _DataRow(
                  label: 'Статус связи',
                  value: state.syncError == null ? (state.fromCache ? 'Показаны сохранённые данные' : 'Данные актуальны') : 'Нет связи — показаны сохранённые данные',
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 16,
                  runSpacing: 4,
                  children: <Widget>[
                    InlineLink(
                      label: 'Сайт проекта',
                      onTap: () => openHttp(context, 'https://prostart-brsm.xyz/', errorMessage: 'Не удалось открыть сайт'),
                    ),
                    InlineLink(
                      label: 'Государственный банк вакансий',
                      onTap: () => openHttp(context, 'https://gsz.gov.by/registration/vacancy-search/', errorMessage: 'Не удалось открыть сайт ГСЗ'),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          const NoticeBanner(
            title: 'Правовая оговорка',
            text: '«ПРОСТАРТ» — концепция-прототип молодёжного навигатора. Приложение не является официальным сервисом БРСМ и не является работодателем: условия работы и оформление согласуются напрямую с нанимателем.',
            icon: Icons.info_outline_rounded,
          ),
          const SizedBox(height: 14),
          Text(
            'Шрифты Manrope и Onest распространяются по лицензии SIL Open Font License. Иконки — Material Symbols.',
            textAlign: TextAlign.center,
            style: AppText.small(p).copyWith(fontSize: 11.5, height: 1.45),
          ),
        ],
      ),
    );
  }
}

class _DataRow extends StatelessWidget {
  const _DataRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Padding(
      padding: const EdgeInsets.only(bottom: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          SizedBox(
            width: 150,
            child: Text(label, style: AppText.small(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w600)),
          ),
          Expanded(
            child: Text(value, style: AppText.label(p).copyWith(fontSize: 12.5, fontWeight: FontWeight.w700, color: p.ink)),
          ),
        ],
      ),
    );
  }
}
