import { readFileSync, writeFileSync } from 'node:fs';

function edit(path, pairs) {
  let s = readFileSync(path, 'utf-8').replace(/\r\n/g, '\n');
  for (const [oldText, newText, label] of pairs) {
    const n = s.split(oldText).length - 1;
    if (n !== 1) {
      console.error(`MISS ${path} :: ${label} count=${n}`);
      process.exit(1);
    }
    s = s.replace(oldText, newText);
  }
  writeFileSync(path, s.replace(/\n/g, '\r\n'));
  console.log('ok', path);
}

// 1) 后台友链表单：url/头像补上限，描述与后端统一 120
edit('app/pages/admin/links.vue', [
  [
    '<ElInput v-model="form.url" placeholder="https://example.com" />',
    '<ElInput v-model="form.url" placeholder="https://example.com" maxlength="300" />',
    'url',
  ],
  ['maxlength="80" show-word-limit', 'maxlength="120" show-word-limit', 'description'],
]);

// 2) 分类描述与后端统一 200
edit('app/pages/admin/categories.vue', [
  ['maxlength="120" show-word-limit', 'maxlength="200" show-word-limit', 'description'],
]);

// 3) 相册（列表弹窗 + 详情编辑）描述统一 200
edit('app/pages/admin/albums/index.vue', [
  ['maxlength="120" show-word-limit', 'maxlength="200" show-word-limit', 'description'],
]);
edit('app/pages/admin/albums/[id].vue', [['maxlength="120"', 'maxlength="200"', 'description']]);

// 4) 文章表单：标题/摘要与后端统一 200/300
edit('app/components/admin/ArticleForm.vue', [
  ['maxlength="120"', 'maxlength="200"', 'title'],
  ['maxlength="200"', 'maxlength="300"', 'summary'],
]);

// 5) 站点设置：个性签名/头像/邮箱/社交链接补上限
edit('app/pages/admin/about.vue', [
  ['maxlength="80" show-word-limit', 'maxlength="300" show-word-limit', 'bio'],
  [
    '<ElInput v-model="form.avatar" placeholder="也可直接填写图片 URL" />',
    '<ElInput v-model="form.avatar" placeholder="也可直接填写图片 URL" maxlength="300" />',
    'avatar',
  ],
  [
    '<ElInput v-model="form.email" placeholder="hi@example.com" />',
    '<ElInput v-model="form.email" placeholder="hi@example.com" maxlength="120" />',
    'email',
  ],
  [
    '<ElInput v-model="form.github" placeholder="https://github.com/用户名" />',
    '<ElInput v-model="form.github" placeholder="https://github.com/用户名" maxlength="300" />',
    'github',
  ],
  [
    '<ElInput v-model="form.weibo" placeholder="微博个人页地址" />',
    '<ElInput v-model="form.weibo" placeholder="微博个人页地址" maxlength="300" />',
    'weibo',
  ],
  [
    '<ElInput v-model="form.twitter" placeholder="https://x.com/用户名" />',
    '<ElInput v-model="form.twitter" placeholder="https://x.com/用户名" maxlength="300" />',
    'twitter',
  ],
  [
    '<ElInput v-model="item.name" placeholder="名称" class="w-28!" size="small" />',
    '<ElInput v-model="item.name" placeholder="名称" class="w-28!" size="small" maxlength="40" />',
    'social-name',
  ],
  [
    '<ElInput v-model="item.url" placeholder="链接地址" class="flex-1" size="small" />',
    '<ElInput v-model="item.url" placeholder="链接地址" class="flex-1" size="small" maxlength="300" />',
    'social-url',
  ],
]);

console.log('all client maxlengths aligned');
