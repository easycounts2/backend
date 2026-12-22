/* global jest */
// Reanimated 4 en Jest: usa su resolutor (package.json) y su preparación de pruebas.
require('react-native-reanimated').setUpTests();

// La WebView es nativa: en las pruebas no existe (solo la usa el CAPTCHA del móvil).
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => 'file:///tmp/card.png') }));
// LivingCircle usa gestos: preparación oficial de gesture-handler. Su enlace con el hilo de UI es solo nativo.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
// Screen lee las zonas seguras para la barra inferior: valores fijos de prueba.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
