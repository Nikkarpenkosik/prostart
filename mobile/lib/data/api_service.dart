import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../logic.dart';
import '../models.dart';

/// Базовый адрес сайта. Можно переопределить при сборке:
/// flutter build apk --dart-define=PROSTART_SITE_URL=https://prostart-brsm.xyz
const String kSiteBaseUrl = String.fromEnvironment(
  'PROSTART_SITE_URL',
  defaultValue: 'https://prostart-brsm.xyz',
);

/// Превращает путь из данных сайта (assets/...) в абсолютную ссылку.
String siteAssetUrl(String path, {String baseUrl = kSiteBaseUrl}) {
  final value = path.trim();
  if (value.isEmpty) return '';
  if (RegExp(r'^(https?:)?//', caseSensitive: false).hasMatch(value) || value.startsWith('data:')) {
    return value.startsWith('//') ? 'https:$value' : value;
  }
  final clean = value.startsWith('/') ? value.substring(1) : value;
  return '$baseUrl/$clean';
}

class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Контракт сети приложения — позволяет подменять сервер в тестах.
abstract class ProstartApi {
  Future<Map<String, dynamic>> fetchPublic();

  Future<Map<String, dynamic>> fetchVacancyFeed();

  Future<AiAnswer> explain({required String title, String category = ''});

  Future<void> submitOpportunity(Map<String, String> fields);
}

class HttpProstartApi implements ProstartApi {
  HttpProstartApi({http.Client? client, this.baseUrl = kSiteBaseUrl}) : _client = client ?? http.Client();

  final http.Client _client;
  final String baseUrl;

  static const Duration _timeout = Duration(seconds: 15);
  static const Duration _submitTimeout = Duration(seconds: 25);
  static const Map<String, String> _baseHeaders = <String, String>{
    'Accept': 'application/json',
    'User-Agent': 'PROSTART-Mobile/1.0 (Flutter)',
  };

  Uri _uri(String path) => Uri.parse('$baseUrl$path');

  Map<String, dynamic> _decodeMap(List<int> bytes, {String? errorContext}) {
    final text = utf8.decode(bytes, allowMalformed: true);
    try {
      final decoded = jsonDecode(text);
      if (decoded is Map) {
        return decoded.map((key, value) => MapEntry(key.toString(), value));
      }
      throw const FormatException('Ответ сервера не является объектом');
    } on FormatException {
      throw ApiException(errorContext ?? 'Сервер вернул неожиданный ответ. Попробуй позже.');
    }
  }

  String _serverError(List<int> bytes, String fallback) {
    try {
      final decoded = jsonDecode(utf8.decode(bytes, allowMalformed: true));
      if (decoded is Map && decoded['error'] != null) return decoded['error'].toString();
    } catch (_) {
      // тело не JSON — используем общий текст
    }
    return fallback;
  }

  Future<ApiException> _networkError(Object error) async {
    if (error is ApiException) return error;
    if (error is TimeoutException) return const ApiException('Сайт не отвечает. Проверь интернет и попробуй ещё раз.');
    if (error is HandshakeException || error is TlsException) {
      return const ApiException('Не удалось установить защищённое соединение с сайтом. Проверь дату и время на устройстве и попробуй ещё раз.');
    }
    if (error is SocketException) {
      return const ApiException('Нет подключения к интернету. Проверь сеть и попробуй ещё раз.');
    }
    if (error is http.ClientException) {
      return const ApiException('Соединение с сайтом прервалось. Проверь интернет и попробуй ещё раз.');
    }
    if (error is HttpException) {
      return const ApiException('Не удалось связаться с сайтом. Попробуй ещё раз.');
    }
    return const ApiException('Не удалось получить данные с сайта. Попробуй позже.');
  }

  @override
  Future<Map<String, dynamic>> fetchPublic() async {
    try {
      final response = await _client.get(_uri('/api/public'), headers: _baseHeaders).timeout(_timeout);
      if (response.statusCode != 200) {
        throw ApiException(_serverError(response.bodyBytes, 'Сайт временно недоступен (код ${response.statusCode}).'));
      }
      return _decodeMap(response.bodyBytes);
    } catch (error) {
      throw await _networkError(error);
    }
  }

  @override
  Future<Map<String, dynamic>> fetchVacancyFeed() async {
    try {
      final response = await _client.get(
        _uri('/data/vacancies.js'),
        headers: const <String, String>{'Accept': '*/*', 'User-Agent': 'PROSTART-Mobile/1.0 (Flutter)'},
      ).timeout(_timeout);
      if (response.statusCode != 200) {
        throw ApiException('Лента вакансий недоступна (код ${response.statusCode}).');
      }
      final script = utf8.decode(response.bodyBytes, allowMalformed: true);
      try {
        return parseVacancyFeedScript(script);
      } on FormatException {
        throw const ApiException('Лента вакансий пришла в неожиданном формате.');
      }
    } catch (error) {
      throw await _networkError(error);
    }
  }

  @override
  Future<AiAnswer> explain({required String title, String category = ''}) async {
    try {
      final response = await _client
          .post(
            _uri('/api/ai/explain'),
            headers: const <String, String>{..._baseHeaders, 'Content-Type': 'application/json'},
            body: jsonEncode(<String, String>{'title': title, 'category': category}),
          )
          .timeout(_timeout);
      if (response.statusCode != 200) {
        throw ApiException(_serverError(response.bodyBytes, 'ИИ сейчас недоступен. Попробуй позже.'));
      }
      final answer = AiAnswer.fromJson(_decodeMap(response.bodyBytes));
      if (answer.text.trim().isEmpty) throw const ApiException('ИИ не дал ответа. Попробуй позже.');
      return answer;
    } catch (error) {
      throw await _networkError(error);
    }
  }

  @override
  Future<void> submitOpportunity(Map<String, String> fields) async {
    try {
      final response = await _client
          .post(
            _uri('/api/submissions'),
            headers: const <String, String>{..._baseHeaders, 'Content-Type': 'application/json'},
            body: jsonEncode(fields),
          )
          .timeout(_submitTimeout);
      if (response.statusCode != 200 && response.statusCode != 201) {
        throw ApiException(_serverError(response.bodyBytes, 'Не удалось отправить заявку. Попробуй позже.'));
      }
    } catch (error) {
      throw await _networkError(error);
    }
  }
}
