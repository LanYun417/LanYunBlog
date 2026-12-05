module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'],
    ],
    // 词表与 docs/standards.md 第 14 章保持一致；影响面很广时允许省略 scope
    'scope-enum': [
      2,
      'always',
      ['pages', 'components', 'server', 'stores', 'composables', 'ui', 'seo', 'deps', 'config', 'docs'],
    ],
    'scope-empty': [0],
    // 中文 subject 不做大小写校验，但结尾不允许标点
    'subject-case': [0],
    'subject-full-stop': [2, 'never', '.'],
    'subject-empty': [2, 'never'],
    'header-max-length': [2, 'always', 100],
  },
};
