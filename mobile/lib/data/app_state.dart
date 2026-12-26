import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:shared_preferences/shared_preferences.dart';

import '../logic.dart';
import '../models.dart';
import 'api_service.dart';

/// Состояние приложения: данные сайта, кэш, фильтры каталога, отклики и тема.
class AppState extends ChangeNotifier {
  AppState({required this.api});

  final ProstartApi api;

  SharedPreferences? _prefs;
  bool _initializing = true;
  bool _refreshing = false;
  bool _fromCache = false;
  bool _hasPublicData = false;
  String? _syncError;
  DateTime? _lastSync;

  ThemeMode _themeMode = ThemeMode.system;
  int _tabIndex = 0;

  StaticContent _content = StaticContent.empty;
  SiteData _site = SiteData.empty;
  List<Vacancy> _feedItems = const <Vacancy>[];
  List<Vacancy> _vacancies = const <Vacancy>[];
  List<DetachmentVacancy> _detachmentVacancies = const <DetachmentVacancy>[];
  List<ApplicationItem> _applications = const <ApplicationItem>[];
  String _feedGeneratedAt = '';

  String _query = '';
  int? _age;
  String _city = '';
  String _category = '';
  String _region = '';

  static const String _themeKey = 'prostart.theme';
  static const String _applicationsKey = 'prostart.applications';
  static const String _cachePublicKey = 'prostart.cache.public';
  static const String _cacheFeedKey = 'prostart.cache.feed';
  static const String _cacheSavedAtKey = 'prostart.cache.savedAt';

  // ---------------------------------------------------------------- getters

  bool get initializing => _initializing;
  bool get refreshing => _refreshing;
  bool get fromCache => _fromCache;
  String? get syncError => _syncError;
  DateTime? get lastSync => _lastSync;
  String get feedGeneratedAt => _feedGeneratedAt;

  ThemeMode get themeMode => _themeMode;
  int get tabIndex => _tabIndex;

  List<DetachmentProfile> get profiles => _content.profiles;
  List<RightTopic> get rightsTopics => _content.rightsTopics;
  List<CatalogCategory> get catalogCategories => _content.catalogCategories;
  List<NewsItem> get news => _content.news;

  // Пока публичные данные сайта не загружены, показываем встроенный набор из data/seed-content.js.
  List<GalleryItem> get gallery => _hasPublicData ? _site.gallery : _content.gallery;
  List<VolunteerSquad> get volunteers => _hasPublicData ? _site.volunteers : _content.volunteers;
  List<VolunteerCampaign> get campaigns => _hasPublicData ? _site.volunteerCampaigns : _content.campaigns;
  List<DocumentItem> get documents => _hasPublicData ? _site.documents : _content.documents;

  List<Vacancy> get vacancies => _vacancies;
  List<DetachmentVacancy> get detachmentVacancies => _detachmentVacancies;

  /// Имя Telegram-бота для откликов; откатывается на стандартного бота при пустом значении.
  String get botUsername => normalizeBotUsername(_site.botUsername);

  String get query => _query;
  int? get age => _age;
  String get city => _city;
  String get category => _category;
  String get region => _region;

  bool get filtersActive =>
      _query.trim().isNotEmpty || _age != null || _city.isNotEmpty || _category.isNotEmpty || _region.isNotEmpty;

  /// Открытые вакансии, подходящие подросткам 14–18 лет (без «18+» и «до 14»).
  List<Vacancy> get openVacancies => _vacancies
      .where((vacancy) => effectiveStatus(vacancy) == 'open' && isTeenSuitable(vacancy))
      .toList(growable: false);

  List<Vacancy> get filteredVacancies => filterVacancies(
        _vacancies,
        query: _query,
        age: _age,
        city: _city,
        category: _category,
        region: _region,
      );

  /// Количество вакансий по регионам для карты: учитывает поиск, возраст,
  /// направление и город, но не выбранный регион — чтобы было видно все области.
  Map<String, int> get regionCounts {
    final counts = <String, int>{for (final key in kBelarusRegionKeys) key: 0};
    final scoped = filterVacancies(
      _vacancies,
      query: _query,
      age: _age,
      city: _city,
      category: _category,
    );
    for (final vacancy in scoped) {
      final key = regionForVacancy(vacancy);
      if (counts.containsKey(key)) counts[key] = counts[key]! + 1;
    }
    return counts;
  }

  List<Vacancy> get regionVacancies => _region.isEmpty
      ? openVacancies
      : openVacancies.where((vacancy) => regionForVacancy(vacancy) == _region).toList(growable: false);

  List<String> get availableCities => uniqueCities(regionVacancies);
  List<String> get availableCategories => uniqueCategories(openVacancies);

  List<DetachmentVacancy> detachmentsForProfile(String profileId) =>
      _detachmentVacancies.where((vacancy) => vacancy.profile == profileId).toList(growable: false);

  DetachmentProfile? profileById(String id) {
    for (final profile in _content.profiles) {
      if (profile.id == id) return profile;
    }
    return null;
  }

  /// Количество мест в перечне студотрядов (если число указано строкой).
  int get detachmentPlacesTotal => _detachmentVacancies.fold<int>(
        0,
        (sum, vacancy) => sum + (int.tryParse(vacancy.places.trim()) ?? 0),
      );

  List<ApplicationItem> get applications => _applications;
  int get applicationsCount => _applications.length;

  bool isSaved(String id) => _applications.any((item) => item.id == id);

  List<NewsFeedEntry> get newsFeed => buildNewsFeed(
        news: _content.news,
        campaigns: campaigns,
        gallery: gallery,
      );

  String get lastSyncLabel {
    final value = _lastSync;
    if (value == null) return 'ещё не обновлялось';
    final local = value.toLocal();
    return '${formatRuDate(local)} в ${formatTime(local)}';
  }

  Future<void>? _initFuture;

  // ------------------------------------------------------------------- init

  /// Запускает инициализацию один раз: повторные вызовы возвращают тот же Future.
  Future<void> init() => _initFuture ??= _init();

  Future<void> _init() async {
    try {
      _prefs = await SharedPreferences.getInstance();
    } catch (_) {
      _prefs = null;
    }
    _restorePrefs();
    await _loadBundled();
    _applyCachedData();
    _applyContent();
    _initializing = false;
    notifyListeners();
    unawaited(refresh());
  }

  void _restorePrefs() {
    final prefs = _prefs;
    if (prefs == null) return;
    final theme = prefs.getString(_themeKey);
    _themeMode = switch (theme) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
    final rawApplications = prefs.getString(_applicationsKey);
    if (rawApplications != null) {
      try {
        final decoded = jsonDecode(rawApplications);
        if (decoded is List) {
          _applications = decoded
              .whereType<Map>()
              .map((item) => ApplicationItem.fromJson(asMap(item)))
              .where((item) => item.id.isNotEmpty)
              .toList(growable: false);
        }
      } catch (_) {
        _applications = const <ApplicationItem>[];
      }
    }
  }

  Future<void> _loadBundled() async {
    try {
      final raw = await rootBundle.loadString('assets/data/site_fallback.json');
      _content = StaticContent.fromJson(asMap(jsonDecode(raw)));
    } catch (_) {
      _content = StaticContent.empty;
    }
    try {
      final raw = await rootBundle.loadString('assets/data/vacancies.json');
      final feed = VacancyFeed.fromJson(asMap(jsonDecode(raw)));
      _feedItems = feed.items;
      _feedGeneratedAt = feed.generatedAt;
    } catch (_) {
      _feedItems = const <Vacancy>[];
    }
    try {
      final raw = await rootBundle.loadString('assets/data/detachment_vacancies.json');
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        _detachmentVacancies = decoded
            .whereType<Map>()
            .map((item) => DetachmentVacancy.fromJson(asMap(item)))
            .toList(growable: false);
      }
    } catch (_) {
      _detachmentVacancies = const <DetachmentVacancy>[];
    }
  }

  void _applyCachedData() {
    final prefs = _prefs;
    if (prefs == null) return;
    final cachedPublic = prefs.getString(_cachePublicKey);
    if (cachedPublic != null) {
      try {
        _site = SiteData.fromJson(asMap(jsonDecode(cachedPublic)));
        _hasPublicData = true;
        _fromCache = true;
      } catch (_) {
        // повреждённый кэш игнорируем — останутся встроенные данные
      }
    }
    final cachedFeed = prefs.getString(_cacheFeedKey);
    if (cachedFeed != null) {
      try {
        final feed = VacancyFeed.fromJson(asMap(jsonDecode(cachedFeed)));
        if (feed.items.isNotEmpty) {
          _feedItems = feed.items;
          _feedGeneratedAt = feed.generatedAt;
          _fromCache = true;
        }
      } catch (_) {
        // повреждённый кэш игнорируем
      }
    }
    final savedAt = prefs.getString(_cacheSavedAtKey);
    if (savedAt != null) _lastSync = DateTime.tryParse(savedAt);
  }

  void _applyContent() {
    _vacancies = mergeVacancies(_feedItems, _site.vacancies);
    // Если после обновления данных выбранного города или направления больше нет — сбрасываем фильтр.
    if (_city.isNotEmpty && !availableCities.contains(_city)) _city = '';
    if (_category.isNotEmpty && !availableCategories.contains(_category)) _category = '';
  }

  /// Загружает свежие данные с сайта. При ошибке остаётся кэш/встроенные данные.
  Future<void> refresh() async {
    if (_refreshing) return;
    _refreshing = true;
    _syncError = null;
    notifyListeners();
    var ok = false;
    String? firstError;
    try {
      try {
        final raw = await api.fetchPublic();
        _site = SiteData.fromJson(raw);
        _hasPublicData = true;
        ok = true;
        await _prefs?.setString(_cachePublicKey, jsonEncode(raw));
      } catch (error) {
        firstError ??= _syncMessage(error);
      }
      try {
        final raw = await api.fetchVacancyFeed();
        final feed = VacancyFeed.fromJson(raw);
        if (feed.items.isNotEmpty) {
          _feedItems = feed.items;
          _feedGeneratedAt = feed.generatedAt;
          ok = true;
          await _prefs?.setString(_cacheFeedKey, jsonEncode(raw));
        }
      } catch (error) {
        firstError ??= _syncMessage(error);
      }
      _applyContent();
      if (ok) {
        _lastSync = DateTime.now();
        _fromCache = false;
        _syncError = null;
        await _prefs?.setString(_cacheSavedAtKey, _lastSync!.toIso8601String());
      } else {
        _syncError = firstError ?? 'Нет связи с сайтом. Показаны сохранённые данные.';
      }
    } finally {
      _refreshing = false;
      notifyListeners();
    }
  }

  /// Понятный пользователю текст ошибки связи без служебных префиксов исключений.
  String _syncMessage(Object error) {
    if (error is ApiException) return error.message;
    if (error is TimeoutException) return 'Сайт не отвечает. Проверь интернет и попробуй ещё раз.';
    return 'Не удалось связаться с сайтом. Проверь интернет и попробуй ещё раз.';
  }

  // ---------------------------------------------------------------- filters

  void setTabIndex(int index) {
    if (index == _tabIndex || index < 0 || index > 4) return;
    _tabIndex = index;
    notifyListeners();
  }

  void setQuery(String value) {
    if (value == _query) return;
    _query = value;
    notifyListeners();
  }

  void toggleAge(int value) {
    _age = _age == value ? null : value;
    notifyListeners();
  }

  void setAge(int? value) {
    if (value == _age) return;
    _age = value;
    notifyListeners();
  }

  void setCity(String value) {
    if (value == _city) return;
    _city = value;
    notifyListeners();
  }

  void setCategory(String value) {
    if (value == _category) return;
    _category = value;
    notifyListeners();
  }

  void setRegion(String value) {
    final next = kBelarusRegionKeys.contains(value) ? value : '';
    if (next == _region) return;
    _region = next;
    if (_city.isNotEmpty && !availableCities.contains(_city)) _city = '';
    notifyListeners();
  }

  /// Повторное нажатие на выбранный регион возвращает «Всю Беларусь».
  void toggleRegion(String value) => setRegion(value == _region ? '' : value);

  void resetFilters() {
    if (!filtersActive) return;
    _query = '';
    _age = null;
    _city = '';
    _category = '';
    _region = '';
    notifyListeners();
  }

  /// Открыть каталог с заданным поисковым запросом (используется с главной).
  void searchInCatalog(String value) {
    _query = value.trim();
    _age = null;
    _city = '';
    _category = '';
    _region = '';
    _tabIndex = 1;
    notifyListeners();
  }

  // ----------------------------------------------------------- applications

  ApplicationStatus statusOf(ApplicationItem item) => applicationStatus(
        item,
        vacancies: _vacancies,
        detachments: _detachmentVacancies,
      );

  /// Сохраняет отклик локально. Возвращает false, если он уже был сохранён.
  Future<bool> saveApplication({
    required String id,
    required String title,
    required String employer,
    required String city,
  }) async {
    if (id.isEmpty || isSaved(id)) return false;
    final item = ApplicationItem(
      id: id,
      title: title,
      employer: employer,
      city: city,
      date: formatRuDate(DateTime.now()),
    );
    _applications = <ApplicationItem>[item, ..._applications];
    await _persistApplications();
    notifyListeners();
    return true;
  }

  Future<void> removeApplication(String id) async {
    final next = _applications.where((item) => item.id != id).toList(growable: false);
    if (next.length == _applications.length) return;
    _applications = next;
    await _persistApplications();
    notifyListeners();
  }

  Future<void> _persistApplications() async {
    try {
      await _prefs?.setString(
        _applicationsKey,
        jsonEncode(_applications.map((item) => item.toJson()).toList(growable: false)),
      );
    } catch (_) {
      // хранилище недоступно — отклики останутся в памяти до перезапуска
    }
  }

  // ------------------------------------------------------------------ theme

  Future<void> setThemeMode(ThemeMode mode) async {
    if (mode == _themeMode) return;
    _themeMode = mode;
    notifyListeners();
    try {
      await _prefs?.setString(
        _themeKey,
        switch (mode) {
          ThemeMode.light => 'light',
          ThemeMode.dark => 'dark',
          ThemeMode.system => 'system',
        },
      );
    } catch (_) {
      // настройка не сохранилась — не критично
    }
  }
}
