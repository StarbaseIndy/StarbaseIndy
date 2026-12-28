'use strict';

module.exports = [
  { ignores: ['.aws-sam/**', '**/.aws-sam/**'] },
  require('@eslint/js').configs.recommended,
  {
    languageOptions: { sourceType: 'commonjs', globals: require('globals').node },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^_', caughtErrors: 'none' }],
      quotes: ['error', 'single', { avoidEscape: true }],
    },
  },
  { files: ['konopas-publish/**/*.{js,mjs}'], languageOptions: { sourceType: 'module' } },
];
