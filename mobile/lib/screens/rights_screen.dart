import 'package:material_ui/material_ui.dart';

import '../responsive.dart';
import '../theme.dart';
import '../utils/links.dart';
import '../widgets/common.dart';
import '../widgets/subpage_hero.dart';
import 'documents_screen.dart';

/// Экран «Преимущества студотряда»: гарантии, финансовая льгота и памятка о правах.
class RightsScreen extends StatelessWidget {
  const RightsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final p = context.palette;
    final isLight = p.brightness == Brightness.light;
    final accentFg = isLight ? p.primary : p.accent;
    final benefits = <(IconData, String, String)>[
      (Icons.payments_outlined, 'Зарплата по договору', 'Полная и своевременная выплата заработка.'),
      (Icons.schedule_rounded, 'Понятный график', 'Рабочее время и отдых определены заранее.'),
      (Icons.health_and_safety_outlined, 'Безопасность', 'Инструктаж, безопасные условия и необходимые СИЗ.'),
      (Icons.fact_check_outlined, 'Государственный контроль', 'Соблюдение трудовых прав контролируют уполномоченные органы.'),
      (Icons.emoji_events_outlined, 'Признание и награды', 'Отмечают лучших бойцов, командиров и комиссаров.'),
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Преимущества')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: 1000),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Знать свои права важно',
            title: 'Преимущества',
            titleAccent: 'студотряда',
            text: 'Официальное оформление, понятный график, безопасные условия и финансовые преимущества.',
            icon: Icons.verified_user_rounded,
          ),
          const SizedBox(height: 18),
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            radius: 22,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Eyebrow('Твои гарантии'),
                const SizedBox(height: 8),
                Text('Почему студотряд — больше, чем подработка', style: AppText.h2(p).copyWith(fontSize: 21)),
                const SizedBox(height: 6),
                Text('Официальная работа, защита и поддержка на каждом этапе.', style: AppText.bodyText(p)),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // Финансовый плюс: 13% подоходного налога остаются у участника.
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: <Color>[Color(0xFF1E4D3D), Color(0xFF15392F)],
              ),
              borderRadius: BorderRadius.circular(18),
              boxShadow: <BoxShadow>[BoxShadow(color: p.primary.withValues(alpha: 0.18), blurRadius: 28, offset: const Offset(0, 12))],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Eyebrow('Твой финансовый плюс', onDark: true, color: Color(0xFFD5E8D9)),
                const SizedBox(height: 10),
                const Text(
                  '13%',
                  style: TextStyle(fontFamily: AppText.display, fontSize: 52, height: 1.0, fontWeight: FontWeight.w800, letterSpacing: -2.4, color: Colors.white),
                ),
                const SizedBox(height: 6),
                const Text('Остаётся у тебя', style: TextStyle(fontFamily: AppText.display, fontSize: 20, fontWeight: FontWeight.w700, color: Colors.white)),
                const SizedBox(height: 8),
                const Text(
                  'Доходы участников студотрядов освобождаются от подоходного налога — подп. 1.51 п. 1 ст. 208 НК РБ.',
                  style: TextStyle(fontFamily: AppText.body, fontSize: 12.5, height: 1.6, fontWeight: FontWeight.w500, color: Color(0xFFE1EEE5)),
                ),
                const SizedBox(height: 12),
                InlineLink(
                  label: 'Налоговый кодекс',
                  color: Colors.white,
                  onTap: () => openHttp(
                    context,
                    'https://avcd.by/book/statja-208-dohody-osvobozhdaemye-ot-podohodnogo-naloga-s-fizicheskih-lic/',
                    errorMessage: 'Не удалось открыть источник',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            radius: 22,
            shadow: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text('Что даёт официальное оформление', style: AppText.h3(p)),
                const SizedBox(height: 14),
                for (var i = 0; i < benefits.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(color: p.greenSoft, borderRadius: BorderRadius.circular(12)),
                        child: Icon(benefits[i].$1, size: 20, color: accentFg),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(benefits[i].$2, style: AppText.bodyStrong(p).copyWith(fontWeight: FontWeight.w700)),
                            const SizedBox(height: 2),
                            Text(benefits[i].$3, style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 22),
          const Eyebrow('Памятка'),
          const SizedBox(height: 8),
          Text('Что важно помнить', style: AppText.h2(p).copyWith(fontSize: 21)),
          const SizedBox(height: 12),
          if (state.rightsTopics.isEmpty)
            Text('Памятка появится после обновления данных.', style: AppText.bodyText(p))
          else
            for (final topic in state.rightsTopics)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: SurfaceCard(
                  padding: const EdgeInsets.all(16),
                  radius: 18,
                  shadow: false,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(topic.title, style: AppText.title(p).copyWith(fontSize: 15.5)),
                      const SizedBox(height: 5),
                      Text(topic.text, style: AppText.bodyText(p).copyWith(fontSize: 13.5)),
                    ],
                  ),
                ),
              ),
          const SizedBox(height: 10),
          NoticeBanner(
            title: 'Важно',
            text: 'Льгота действует при соблюдении требований законодательства. Условия и оплату закрепляют в договоре.',
          ),
        ],
      ),
    );
  }
}

/// Экран «Родителям о работе детей»: безопасность сайта, согласие и гарантии по ТК РБ.
class ParentsScreen extends StatelessWidget {
  const ParentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    final siteFacts = <String>[
      '«ПРОСТАРТ» — концепция-прототип молодёжного навигатора, а не официальный сервис БРСМ и не работодатель.',
      'Приложение не собирает персональные данные подростков: регистрации нет, а список «Мои отклики» хранится только на этом устройстве.',
      'Предложения от организаций публикуются только после проверки модератором; обычные вакансии сверяются с государственным банком вакансий ГСЗ (gsz.gov.by).',
      'Трудоустройство всегда происходит напрямую у нанимателя по трудовому договору — приложение лишь помогает найти предложения и разобраться в условиях.',
    ];
    final consent = <(String, String)>[
      ('С 16 лет', 'Ребёнок заключает трудовой договор самостоятельно, согласие родителей не требуется (ст. 21, 272 ТК РБ).'),
      ('С 14 до 16 лет', 'Трудовой договор возможен только с письменного согласия одного из родителей (усыновителей, попечителей) и только на лёгкой работе, не вредной для здоровья и не мешающей учёбе (ст. 21, 272 ТК РБ).'),
      ('Как оформить согласие', 'Достаточно отдельного письменного заявления на имя нанимателя. Нотариальное заверение законом не требуется.'),
      ('Если согласия нет', 'Договор с подростком 14–16 лет без вашего письменного согласия недействителен, как и договор с лицом моложе 14 лет (ст. 22 ТК РБ).'),
    ];
    final guarantees = <(String, String)>[
      ('Сокращённое рабочее время', 'Не более 23 часов в неделю в 14–16 лет и не более 35 часов в 16–18 лет; в учебное время — вдвое меньше (ст. 114, 115 ТК РБ).'),
      ('Запрет переработок', 'До 18 лет запрещены ночные смены (22:00–6:00), сверхурочные, работа в выходные и праздничные дни (ст. 117, 120, 276 ТК РБ).'),
      ('Только безопасный труд', 'До 18 лет запрещены тяжёлые работы и работы с вредными или опасными условиями труда (ст. 274 ТК РБ, список — постановление Минтруда и соцзащиты от 07.02.2025 № 12).'),
      ('Медосмотр за счёт нанимателя', 'Перед началом работы и далее ежегодно до 18 лет — обязательный медицинский осмотр (ст. 275 ТК РБ).'),
      ('Без испытательного срока', 'При приёме несовершеннолетнего наниматель не вправе устанавливать предварительное испытание (ст. 28 ТК РБ).'),
      ('Отпуск в удобное время', 'Работникам моложе 18 лет трудовой отпуск предоставляется летом или в другое удобное для них время (ст. 277 ТК РБ).'),
      ('Равные права', 'В трудовых отношениях несовершеннолетние приравнены в правах к совершеннолетним, с дополнительными гарантиями (ст. 273 ТК РБ).'),
      ('Без полной матответственности', 'Договор о полной материальной ответственности можно заключить только с 18 лет (ст. 405 ТК РБ).'),
    ];
    final whereToGo = <(String, String)>[
      ('Сначала — к нанимателю', 'По вопросам условий, оплаты и графика обратитесь к нанимателю или руководителю отряда, а в студотрядах — также к ответственному в учреждении образования.'),
      ('Госинспекция труда', 'На нарушения трудовых прав ребёнка можно пожаловаться в Департамент государственной инспекции труда Министерства труда и социальной защиты.'),
      ('Прокуратура', 'Прокуратура осуществляет надзор за исполнением законодательства о труде несовершеннолетних и принимает обращения граждан.'),
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Родителям')),
      body: ListView(
        padding: context.pagePadding(top: 4, bottom: 28, maxWidth: 1000),
        children: <Widget>[
          const SubpageHero(
            eyebrow: 'Информация для родителей',
            title: 'Родителям',
            titleAccent: 'о работе детей',
            text: 'Как устроена первая работа подростка по законодательству Республики Беларусь, когда нужно ваше письменное согласие и какие гарантии есть у вашего ребёнка.',
            icon: Icons.family_restroom_rounded,
          ),
          const SizedBox(height: 18),
          _ParentsPanel(title: 'Насколько безопасно это приложение', bullets: siteFacts),
          const SizedBox(height: 20),
          const _ParentsHeading(eyebrow: 'Согласие родителей', title: 'Когда нужно ваше письменное согласие'),
          const SizedBox(height: 12),
          _PairsCard(items: consent),
          const SizedBox(height: 10),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text('Источники: ', style: AppText.small(p).copyWith(fontSize: 12)),
              InlineLink(
                label: 'Трудовой кодекс РБ',
                onTap: () => openHttp(context, 'https://pravo.by/document/?guid=3871&p0=hk9900296', errorMessage: 'Не удалось открыть источник'),
              ),
              Text(', ', style: AppText.small(p)),
              InlineLink(
                label: 'разъяснение Минтруда',
                onTap: () => openHttp(context, 'https://mintrud.gov.by/special/ru/zakluchenie-trud-dog-s-nesoversheletnimi-ru/', errorMessage: 'Не удалось открыть источник'),
              ),
              Text('. Перечень лёгких работ для 14–16 лет — постановление Минтруда и соцзащиты от 15.10.2010 № 144.', style: AppText.small(p).copyWith(fontSize: 12)),
            ],
          ),
          const SizedBox(height: 20),
          const _ParentsHeading(eyebrow: 'Гарантии по закону', title: 'Что гарантирует вашему ребёнку государство'),
          const SizedBox(height: 12),
          _PairsCard(items: guarantees),
          const SizedBox(height: 20),
          const _ParentsHeading(eyebrow: 'Студенческие отряды', title: 'Если ребёнок идёт в студотряд'),
          const SizedBox(height: 12),
          _ParentsPanel(
            bullets: const <String>[
              'Деятельность студенческих отрядов регулируется Указом Президента РБ № 58 и Инструкцией № 60 — документы есть в разделе «Нормативная база».',
              'Руководитель отряда — совершеннолетний; участники проходят обязательный медосмотр до начала работы.',
              'Условия, оплату и график закрепляют в договоре с нанимателем — до подписания вы вправе изучить его вместе с ребёнком.',
            ],
            action: FilledButton.icon(
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DocumentsScreen())),
              icon: const Icon(Icons.menu_book_outlined, size: 18),
              label: const Text('Открыть нормативную базу'),
            ),
          ),
          const SizedBox(height: 20),
          const _ParentsHeading(eyebrow: 'Если что-то пошло не так', title: 'Куда обращаться'),
          const SizedBox(height: 12),
          _PairsCard(items: whereToGo),
          const SizedBox(height: 10),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text('Контакты: ', style: AppText.small(p).copyWith(fontSize: 12)),
              InlineLink(
                label: 'Министерство труда и социальной защиты',
                onTap: () => openHttp(context, 'https://mintrud.gov.by', errorMessage: 'Не удалось открыть сайт'),
              ),
              Text('. Актуальные редакции законов проверяйте на ', style: AppText.small(p).copyWith(fontSize: 12)),
              InlineLink(
                label: 'Национальном правовом Интернет-портале',
                onTap: () => openHttp(context, 'https://pravo.by', errorMessage: 'Не удалось открыть сайт'),
              ),
              Text('.', style: AppText.small(p)),
            ],
          ),
          const SizedBox(height: 14),
          const NoticeBanner(
            title: 'Справочная информация',
            text: 'Раздел носит справочный характер и не заменяет юридическую консультацию. Все нормы приведены по Трудовому кодексу Республики Беларусь; перед принятием решения сверяйтесь с актуальной редакцией на pravo.by.',
            icon: Icons.balance_rounded,
          ),
        ],
      ),
    );
  }
}

class _ParentsHeading extends StatelessWidget {
  const _ParentsHeading({required this.eyebrow, required this.title});

  final String eyebrow;
  final String title;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Eyebrow(eyebrow),
        const SizedBox(height: 8),
        Text(title, style: AppText.h2(p).copyWith(fontSize: 21)),
      ],
    );
  }
}

class _ParentsPanel extends StatelessWidget {
  const _ParentsPanel({this.title, required this.bullets, this.action});

  final String? title;
  final List<String> bullets;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      radius: 22,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (title != null) ...<Widget>[
            Text(title!, style: AppText.h3(p).copyWith(fontSize: 18)),
            const SizedBox(height: 12),
          ],
          for (final item in bullets) BulletItem(item),
          if (action != null) ...<Widget>[
            const SizedBox(height: 6),
            action!,
          ],
        ],
      ),
    );
  }
}

class _PairsCard extends StatelessWidget {
  const _PairsCard({required this.items});

  final List<(String, String)> items;

  @override
  Widget build(BuildContext context) {
    final p = context.palette;
    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      radius: 22,
      shadow: false,
      color: p.surfaceSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          for (var i = 0; i < items.length; i++) ...<Widget>[
            if (i > 0) const SizedBox(height: 14),
            Text(items[i].$1, style: AppText.title(p).copyWith(fontSize: 15.5)),
            const SizedBox(height: 4),
            Text(items[i].$2, style: AppText.bodyText(p).copyWith(fontSize: 13.5, height: 1.5)),
          ],
        ],
      ),
    );
  }
}
