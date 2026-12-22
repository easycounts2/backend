/* global jest */
// Reanimated 4 en Jest: usa su resolutor (package.json) y su preparación de pruebas.
require('react-native-reanimated').setUpTests();

// La WebView es nativa: en las pruebas no existe (solo la usa el CAPTCHA del móvil).
jest.mock('react-native-webview', () => ({ WebView: () => null }));
