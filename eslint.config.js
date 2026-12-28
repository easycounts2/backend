// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // El dinero va en céntimos enteros (src/domain/money.ts). parseFloat lee «26,75» como 26 y no avisa.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**'],
    rules: {
      'no-restricted-globals': ['error', { name: 'parseFloat', message: 'Usa parseAmount de @/domain.' }],
      'no-restricted-properties': [
        'error',
        { object: 'Number', property: 'parseFloat', message: 'Usa parseAmount de @/domain.' },
      ],
    },
  },
  {
    ignores: ['dist/*', 'node_modules/*', 'supabase/*'],
  },
]);
