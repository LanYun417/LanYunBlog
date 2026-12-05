import { readFileSync, writeFileSync } from 'node:fs';

const p = 'app/layouts/admin.vue';
let s = readFileSync(p, 'utf-8');

const repls = [
  // 1. 圆角：zyf .tags-item { border-radius: 3px }（近乎直角的小圆角，不是全药丸）
  ['rounded-full border px-2.5 text-[12px]', 'rounded-[3px] border px-2.5 text-[12px]'],
  // 2. 非激活态：去掉自定义 hover（zyf/EP 默认无 hover 换色）
  [
    "'border-[var(--el-color-info-light-8)] bg-[var(--el-color-info-light-9)] text-[var(--el-color-info)] hover:border-[var(--el-color-primary-light-5)] hover:text-[var(--el-color-primary)]'",
    "'border-[var(--el-color-info-light-8)] bg-[var(--el-color-info-light-9)] text-[var(--el-color-info)]'",
  ],
  // 3. 关闭图标对齐 EP 默认：白字 + 标签 hover 色底（激活 = primary-light-3，非激活 = info）
  [
    "route.path === tab.path\n                    ? 'text-white/70 hover:bg-white/20 hover:text-white'\n                    : 'text-[var(--el-text-color-placeholder)] hover:bg-[var(--el-fill-color-dark)] hover:text-[var(--el-color-primary)]'",
    "route.path === tab.path\n                    ? 'text-white hover:bg-[var(--el-color-primary-light-3)] hover:text-white'\n                    : 'text-[var(--el-color-info)] hover:bg-[var(--el-color-info)] hover:text-white'",
  ],
];

for (const [old, nw] of repls) {
  const count = s.split(old).length - 1;
  if (count !== 1) {
    console.error(`MISS/DUP (${count}): ${old.slice(0, 60)}`);
    process.exit(1);
  }
  s = s.replace(old, nw);
}
writeFileSync(p, s);
console.log('tag style patched: 3px radius + EP close hover');
