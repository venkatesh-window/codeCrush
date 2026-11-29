import globals from 'globals';
import tseslint from 'typescript-eslint';
import { baseEslintConfig } from './base.mjs';

export const nestEslintConfig = tseslint.config(...baseEslintConfig, {
  files: ['**/*.ts'],
  languageOptions: {
    ecmaVersion: 2022,
    globals: globals.node,
  },
  rules: {
    '@typescript-eslint/consistent-type-imports': 'off',
  },
});

export default nestEslintConfig;
