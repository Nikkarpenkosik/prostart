/// Модели данных ПРОСТАРТ. Поля соответствуют JSON сайта (api/public и data/*.js).
library;

String asString(Object? value) => value == null ? '' : value.toString();

int? asIntOrNull(Object? value) {
  if (value is int) return value;
  if (value is num) return value.round();
  if (value is String) return int.tryParse(value.trim());
  return null;
}

int asInt(Object? value, [int fallback = 0]) => asIntOrNull(value) ?? fallback;

List<String> asStringList(Object? value) {
  if (value is! List) return const <String>[];
  return value
      .where((item) => item != null)
      .map((item) => item.toString())
      .toList(growable: false);
}

Map<String, dynamic> asMap(Object? value) {
  if (value is Map) {
    return value.map((key, val) => MapEntry(key.toString(), val));
  }
  return const <String, dynamic>{};
}

List<Map<String, dynamic>> asMapList(Object? value) {
  if (value is! List) return const <Map<String, dynamic>>[];
  return value.whereType<Map>().map(asMap).toList(growable: false);
}

/// Возможные статусы вакансии: open, filled, expired, archived.
String effectiveStatus(Vacancy vacancy, {DateTime? now}) {
  if (vacancy.status.isNotEmpty && vacancy.status != 'open') return vacancy.status;
  final until = DateTime.tryParse(vacancy.validUntil ?? '');
  if (until != null && until.isBefore(now ?? DateTime.now())) return 'expired';
  return 'open';
}

class Vacancy {
  const Vacancy({
    required this.id,
    required this.title,
    required this.employer,
    required this.city,
    required this.category,
    required this.pay,
    required this.schedule,
    required this.short,
    required this.description,
    required this.requirements,
    required this.ageLabel,
    required this.tag,
    required this.sourceId,
    required this.sourceName,
    required this.sourceUrl,
    required this.publishedAt,
    required this.validUntil,
    required this.status,
    required this.external,
    required this.teenFriendly,
    required this.gszUrl,
    this.minAge,
    this.maxAge,
  });

  final String id;
  final String title;
  final String employer;
  final String city;
  final String category;
  final String pay;
  final String schedule;
  final String short;
  final String description;
  final List<String> requirements;
  final String ageLabel;
  final String tag;
  final String sourceId;
  final String sourceName;
  final String sourceUrl;
  final String? publishedAt;
  final String? validUntil;
  final String status;
  final bool external;
  final bool teenFriendly;
  final String gszUrl;
  final int? minAge;
  final int? maxAge;

  factory Vacancy.fromJson(Map<String, dynamic> json) {
    final sourceId = asString(json['sourceId']);
    final gszUrl = asString(json['gszUrl']);
    return Vacancy(
      id: asString(json['id']),
      title: asString(json['title']),
      employer: asString(json['employer']),
      city: asString(json['city']),
      category: asString(json['category']).isEmpty ? 'Вакансия' : asString(json['category']),
      pay: asString(json['pay']),
      schedule: asString(json['schedule']),
      short: asString(json['short']),
      description: asString(json['description']),
      requirements: asStringList(json['requirements']),
      ageLabel: asString(json['ageLabel']),
      tag: asString(json['tag']).isEmpty ? 'Вакансия' : asString(json['tag']),
      sourceId: sourceId,
      sourceName: asString(json['sourceName']),
      sourceUrl: asString(json['sourceUrl']),
      publishedAt: json['publishedAt'] == null ? null : asString(json['publishedAt']),
      validUntil: json['validUntil'] == null ? null : asString(json['validUntil']),
      status: asString(json['status']).isEmpty ? 'open' : asString(json['status']),
      external: json['external'] == true,
      teenFriendly: json['teenFriendly'] == true,
      gszUrl: gszUrl,
      minAge: asIntOrNull(json['minAge']),
      maxAge: asIntOrNull(json['maxAge']),
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'title': title,
        'employer': employer,
        'city': city,
        'category': category,
        'pay': pay,
        'schedule': schedule,
        'short': short,
        'description': description,
        'requirements': requirements,
        'ageLabel': ageLabel,
        'tag': tag,
        'sourceId': sourceId,
        'sourceName': sourceName,
        'sourceUrl': sourceUrl,
        'publishedAt': publishedAt,
        'validUntil': validUntil,
        'status': status,
        'external': external,
        'teenFriendly': teenFriendly,
        'gszUrl': gszUrl,
        'minAge': minAge,
        'maxAge': maxAge,
      };

  bool get isOpen => effectiveStatus(this) == 'open';
  bool get hasGszEntry => gszUrl.isNotEmpty;
  String get displayShort => short.isNotEmpty ? short : description;
  String get displayPay => pay.isNotEmpty ? pay : 'Оплата по условиям работодателя';
  String get displaySchedule => schedule.isNotEmpty ? schedule : 'График уточняется';
  String get displayAge => ageLabel.isNotEmpty ? ageLabel : 'Уточняется у работодателя';
  String get sourceHost => sourceName.isNotEmpty ? sourceName : 'сайте источника';
}

class VacancyFeed {
  const VacancyFeed({required this.generatedAt, required this.items});

  final String generatedAt;
  final List<Vacancy> items;

  factory VacancyFeed.fromJson(Map<String, dynamic> json) => VacancyFeed(
        generatedAt: asString(json['generatedAt']),
        items: asMapList(json['items']).map(Vacancy.fromJson).toList(growable: false),
      );

  Map<String, dynamic> toJson() => <String, dynamic>{
        'generatedAt': generatedAt,
        'items': items.map((item) => item.toJson()).toList(growable: false),
      };
}

class GalleryItem {
  const GalleryItem({
    required this.id,
    required this.kind,
    required this.name,
    required this.school,
    required this.city,
    required this.image,
    required this.source,
  });

  final String id;
  final String kind;
  final String name;
  final String school;
  final String city;
  final String image;
  final String source;

  factory GalleryItem.fromJson(Map<String, dynamic> json) => GalleryItem(
        id: asString(json['id']),
        kind: asString(json['kind']),
        name: asString(json['name']),
        school: asString(json['school']),
        city: asString(json['city']),
        image: asString(json['image']),
        source: asString(json['source']),
      );
}

class VolunteerAction {
  const VolunteerAction({
    required this.tag,
    required this.title,
    required this.text,
    required this.link,
    required this.linkText,
  });

  final String tag;
  final String title;
  final String text;
  final String link;
  final String linkText;

  factory VolunteerAction.fromJson(Map<String, dynamic> json) => VolunteerAction(
        tag: asString(json['tag']),
        title: asString(json['title']),
        text: asString(json['text']),
        link: asString(json['link']),
        linkText: asString(json['linkText']),
      );
}

class VolunteerSquad {
  const VolunteerSquad({
    required this.id,
    required this.abbr,
    required this.city,
    required this.title,
    required this.school,
    required this.count,
    required this.description,
    required this.actions,
    required this.photos,
    required this.source,
  });

  final String id;
  final String abbr;
  final String city;
  final String title;
  final String school;
  final int count;
  final String description;
  final List<VolunteerAction> actions;
  final List<String> photos;
  final String source;

  factory VolunteerSquad.fromJson(Map<String, dynamic> json) => VolunteerSquad(
        id: asString(json['id']),
        abbr: asString(json['abbr']),
        city: asString(json['city']),
        title: asString(json['title']),
        school: asString(json['school']),
        count: asInt(json['count']),
        description: asString(json['description']),
        actions: asMapList(json['actions']).map(VolunteerAction.fromJson).toList(growable: false),
        photos: asStringList(json['photos']),
        source: asString(json['source']),
      );
}

class VolunteerCampaign {
  const VolunteerCampaign({
    required this.id,
    required this.title,
    required this.organization,
    required this.city,
    required this.description,
    required this.benefits,
    required this.phone,
    required this.source,
    required this.image,
  });

  final String id;
  final String title;
  final String organization;
  final String city;
  final String description;
  final List<String> benefits;
  final String phone;
  final String source;
  final String image;

  factory VolunteerCampaign.fromJson(Map<String, dynamic> json) => VolunteerCampaign(
        id: asString(json['id']),
        title: asString(json['title']),
        organization: asString(json['organization']),
        city: asString(json['city']),
        description: asString(json['description']),
        benefits: asStringList(json['benefits']),
        phone: asString(json['phone']),
        source: asString(json['source']),
        image: asString(json['image']),
      );
}

class DocumentItem {
  const DocumentItem({
    required this.id,
    required this.label,
    required this.title,
    required this.description,
    required this.file,
    required this.preview,
    required this.link,
    required this.linkText,
  });

  final String id;
  final String label;
  final String title;
  final String description;
  final String file;
  final String preview;
  final String link;
  final String linkText;

  factory DocumentItem.fromJson(Map<String, dynamic> json) => DocumentItem(
        id: asString(json['id']),
        label: asString(json['label']),
        title: asString(json['title']),
        description: asString(json['description']),
        file: asString(json['file']),
        preview: asString(json['preview']),
        link: asString(json['link']),
        linkText: asString(json['linkText']),
      );
}

class NewsItem {
  const NewsItem({
    required this.id,
    required this.title,
    required this.summary,
    required this.publishedAt,
    required this.dateLabel,
    required this.sourceName,
    required this.url,
  });

  final String id;
  final String title;
  final String summary;
  final String publishedAt;
  final String dateLabel;
  final String sourceName;
  final String url;

  factory NewsItem.fromJson(Map<String, dynamic> json) => NewsItem(
        id: asString(json['id']),
        title: asString(json['title']),
        summary: asString(json['summary']),
        publishedAt: asString(json['publishedAt']),
        dateLabel: asString(json['dateLabel']),
        sourceName: asString(json['sourceName']),
        url: asString(json['url']),
      );
}

class DetachmentProfile {
  const DetachmentProfile({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.description,
    required this.count,
    required this.icon,
    required this.accent,
  });

  final String id;
  final String title;
  final String subtitle;
  final String description;
  final String count;
  final String icon;
  final String accent;

  factory DetachmentProfile.fromJson(Map<String, dynamic> json) => DetachmentProfile(
        id: asString(json['id']),
        title: asString(json['title']),
        subtitle: asString(json['subtitle']),
        description: asString(json['description']),
        count: asString(json['count']),
        icon: asString(json['icon']),
        accent: asString(json['accent']),
      );
}

class RightTopic {
  const RightTopic({required this.title, required this.text});

  final String title;
  final String text;

  factory RightTopic.fromJson(Map<String, dynamic> json) => RightTopic(
        title: asString(json['title']),
        text: asString(json['text']),
      );
}

class CatalogCategory {
  const CatalogCategory({required this.id, required this.title, required this.description});

  final String id;
  final String title;
  final String description;

  factory CatalogCategory.fromJson(Map<String, dynamic> json) => CatalogCategory(
        id: asString(json['id']),
        title: asString(json['title']),
        description: asString(json['description']),
      );
}

class DetachmentVacancy {
  const DetachmentVacancy({
    required this.id,
    required this.sourceNumber,
    required this.organization,
    required this.object,
    required this.period,
    required this.places,
    required this.work,
    required this.profile,
    required this.minimumAge,
    required this.duration,
  });

  final String id;
  final int sourceNumber;
  final String organization;
  final String object;
  final String period;
  final String places;
  final String work;
  final String profile;
  final String minimumAge;
  final String duration;

  factory DetachmentVacancy.fromJson(Map<String, dynamic> json) => DetachmentVacancy(
        id: asString(json['id']),
        sourceNumber: asInt(json['sourceNumber']),
        organization: asString(json['organization']),
        object: asString(json['object']),
        period: asString(json['period']),
        places: asString(json['places']),
        work: asString(json['work']),
        profile: asString(json['profile']),
        minimumAge: asString(json['minimumAge']),
        duration: asString(json['duration']),
      );
}

/// Публичные данные сайта из /api/public.
class SiteData {
  const SiteData({
    required this.gallery,
    required this.volunteers,
    required this.volunteerCampaigns,
    required this.documents,
    required this.vacancies,
    this.botUsername = '',
  });

  static const SiteData empty = SiteData(
    gallery: <GalleryItem>[],
    volunteers: <VolunteerSquad>[],
    volunteerCampaigns: <VolunteerCampaign>[],
    documents: <DocumentItem>[],
    vacancies: <Vacancy>[],
  );

  final List<GalleryItem> gallery;
  final List<VolunteerSquad> volunteers;
  final List<VolunteerCampaign> volunteerCampaigns;
  final List<DocumentItem> documents;
  final List<Vacancy> vacancies;
  final String botUsername;

  factory SiteData.fromJson(Map<String, dynamic> json) => SiteData(
        gallery: asMapList(json['gallery']).map(GalleryItem.fromJson).toList(growable: false),
        volunteers: asMapList(json['volunteers']).map(VolunteerSquad.fromJson).toList(growable: false),
        volunteerCampaigns:
            asMapList(json['volunteerCampaigns']).map(VolunteerCampaign.fromJson).toList(growable: false),
        documents: asMapList(json['documents']).map(DocumentItem.fromJson).toList(growable: false),
        vacancies: asMapList(json['vacancies']).map(Vacancy.fromJson).toList(growable: false),
        botUsername: asString(json['botUsername']),
      );
}

/// Статичные разделы сайта (профили, права, категории, новости) из data/*.js.
class StaticContent {
  const StaticContent({
    required this.gallery,
    required this.volunteers,
    required this.campaigns,
    required this.documents,
    required this.news,
    required this.profiles,
    required this.rightsTopics,
    required this.catalogCategories,
  });

  static const StaticContent empty = StaticContent(
    gallery: <GalleryItem>[],
    volunteers: <VolunteerSquad>[],
    campaigns: <VolunteerCampaign>[],
    documents: <DocumentItem>[],
    news: <NewsItem>[],
    profiles: <DetachmentProfile>[],
    rightsTopics: <RightTopic>[],
    catalogCategories: <CatalogCategory>[],
  );

  final List<GalleryItem> gallery;
  final List<VolunteerSquad> volunteers;
  final List<VolunteerCampaign> campaigns;
  final List<DocumentItem> documents;
  final List<NewsItem> news;
  final List<DetachmentProfile> profiles;
  final List<RightTopic> rightsTopics;
  final List<CatalogCategory> catalogCategories;

  factory StaticContent.fromJson(Map<String, dynamic> json) => StaticContent(
        gallery: asMapList(json['gallery']).map(GalleryItem.fromJson).toList(growable: false),
        volunteers: asMapList(json['volunteers']).map(VolunteerSquad.fromJson).toList(growable: false),
        campaigns:
            asMapList(json['volunteerCampaigns']).map(VolunteerCampaign.fromJson).toList(growable: false),
        documents: asMapList(json['documents']).map(DocumentItem.fromJson).toList(growable: false),
        news: asMapList(json['news']).map(NewsItem.fromJson).toList(growable: false),
        profiles: asMapList(json['profiles']).map(DetachmentProfile.fromJson).toList(growable: false),
        rightsTopics: asMapList(json['rightsTopics']).map(RightTopic.fromJson).toList(growable: false),
        catalogCategories:
            asMapList(json['catalogCategories']).map(CatalogCategory.fromJson).toList(growable: false),
      );
}

/// Сохранённый отклик (хранится только на устройстве пользователя).
class ApplicationItem {
  const ApplicationItem({
    required this.id,
    required this.title,
    required this.employer,
    required this.city,
    required this.date,
  });

  final String id;
  final String title;
  final String employer;
  final String city;
  final String date;

  factory ApplicationItem.fromJson(Map<String, dynamic> json) => ApplicationItem(
        id: asString(json['id']),
        title: asString(json['title']),
        employer: asString(json['employer']),
        city: asString(json['city']),
        date: asString(json['date']),
      );

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'title': title,
        'employer': employer,
        'city': city,
        'date': date,
      };
}

/// Ответ ИИ-пояснения (/api/ai/explain).
class AiAnswer {
  const AiAnswer({required this.text, required this.source});

  final String text;
  final String source;

  factory AiAnswer.fromJson(Map<String, dynamic> json) => AiAnswer(
        text: asString(json['text']),
        source: asString(json['source']),
      );

  bool get isManual => source == 'manual';
}
