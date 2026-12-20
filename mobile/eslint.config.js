// Flat config for the Expo app (finding P11). `npm run lint` checks the whole app.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'node_modules/*', '.expo/*'] },
  {
    rules: {
      // Pre-existing patterns, reported as warnings so they stay visible but do not block (see report 11.6).
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'react-hooks/exhaustive-deps': 'warn',
      // React-Compiler-era rules; Animated.Value-in-useRef is the standard RN idiom, not a bug.
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/immutability': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },
  {
    files: ['scripts/**/*.js', '*.config.js'],
    languageOptions: { globals: { Buffer: 'readonly', __dirname: 'readonly', require: 'readonly', module: 'writable' } },
  },
]);
