module.exports = {
  root: true,
  extends: '@react-native',
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint'],
  rules: {
    // Intentional style choices for this codebase.
    curly: 'off',
    'no-bitwise': 'off',
    'no-void': 'off',
    'no-control-regex': 'off',
    quotes: 'off',
    'react-native/no-inline-styles': 'off',
    'react/no-unstable-nested-components': 'off',
    '@typescript-eslint/no-shadow': 'off',
    // Real correctness rules stay strict.
    'react-hooks/exhaustive-deps': 'error',
    'no-console': ['warn', {allow: ['warn', 'error']}],
  },
};
