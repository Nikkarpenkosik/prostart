import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../logic.dart';

/// Открывает внешнюю ссылку (http/https/tel) в браузере или звонилке.
/// Возвращает true, если ссылка была открыта.
Future<bool> openExternal(BuildContext context, String? url, {String errorMessage = 'Не удалось открыть ссылку'}) async {
  final raw = (url ?? '').trim();
  final uri = Uri.tryParse(raw);
  final messenger = ScaffoldMessenger.maybeOf(context);
  if (uri == null || !(uri.scheme == 'https' || uri.scheme == 'http' || uri.scheme == 'tel')) {
    messenger?.showSnackBar(SnackBar(content: Text(errorMessage)));
    return false;
  }
  try {
    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched) {
      messenger?.showSnackBar(SnackBar(content: Text(errorMessage)));
    }
    return launched;
  } catch (_) {
    messenger?.showSnackBar(SnackBar(content: Text(errorMessage)));
    return false;
  }
}

/// Безопасно открывает только http/https-ссылку.
Future<bool> openHttp(BuildContext context, String? url, {String errorMessage = 'Не удалось открыть ссылку'}) {
  final safe = safeHttpUrl(url);
  if (safe.isEmpty) {
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text(errorMessage)));
    return Future<bool>.value(false);
  }
  return openExternal(context, safe, errorMessage: errorMessage);
}
