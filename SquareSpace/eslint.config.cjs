'use strict';

const { createRequire } = require('module');
const metadataRequire = createRequire(require.resolve('./metadata/package.json'));

module.exports = [
  metadataRequire('@eslint/js').configs.recommended,
  {
    languageOptions: { sourceType: 'commonjs', globals: metadataRequire('globals').node },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^_', caughtErrors: 'none' }],
      quotes: ['error', 'single', { avoidEscape: true }],
    },
  },
];
