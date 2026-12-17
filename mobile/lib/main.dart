import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'data/api_service.dart';
import 'data/app_state.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final state = AppState(api: HttpProstartApi());
  runApp(ProstartApp(state: state));
}
