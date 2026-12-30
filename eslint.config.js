import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';

// Existing violations are listed in eslint-suppressions.json, so only new ones fail.
// After fixing old ones, run `npx eslint . --prune-suppressions`.
export default [
  {
    ignores: [
      'dist/',
      '.local/',
      'local-stack/',
      'scratch/',
      'public/',
      'emoria-cozy-reference/',
      'supabase/',
      'docs/',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name='setTimeout'][arguments.length=1], CallExpression[callee.name='setTimeout'][arguments.1.value=0]",
          message: 'Không dùng setTimeout(fn, 0) để vá lỗi timing. Sửa thứ tự cập nhật state/render tận gốc.',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{js,jsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  { files: ['src/**/*.worker.js'], languageOptions: { globals: globals.worker } },
  { files: ['*.js', 'api/**', 'server/**', 'scripts/**'], languageOptions: { globals: globals.node } },
  { files: ['tests/**', 'scripts/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  prettier,
];
