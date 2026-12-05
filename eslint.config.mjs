import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt({
  rules: {
    // 未使用变量按告警处理，允许以 _ 前缀标记有意忽略的参数
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    // void 元素写法由 Prettier 决定，避免 ESLint 与格式化互相拉扯
    'vue/html-self-closing': 'off',
  },
});
