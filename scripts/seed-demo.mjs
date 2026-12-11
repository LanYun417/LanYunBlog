/**
 * 演示数据：让首页、分类、相册、热门分析都有足够内容可展示。
 *
 * 只补缺失的演示文章 / 分类 / 标签 / 友链 / 相册，并重建 demo-* 阅读行为，
 * 可重复执行；不会删除你已有的文章与上传文件。
 *
 * 用法：node scripts/seed-demo.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const dbPath = resolve(process.env.NUXT_DATA_DIR ?? 'data', 'lyblog.db');
mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

const now = new Date();
const stamp = (daysAgo = 0, hour = 9) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 20, 0, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
};

function getOrCreateCategory(name, slug, parentId = null, description = '', sort = 0) {
  const found = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
  if (found) return found.id;
  return db
    .prepare('INSERT INTO categories (name, slug, parent_id, description, sort) VALUES (?, ?, ?, ?, ?)')
    .run(name, slug, parentId, description, sort).lastInsertRowid;
}

function getOrCreateTag(name, slug, color) {
  const found = db.prepare('SELECT id FROM tags WHERE slug = ?').get(slug);
  if (found) return found.id;
  return db.prepare('INSERT INTO tags (name, slug, color) VALUES (?, ?, ?)').run(name, slug, color).lastInsertRowid;
}

const tech = db.prepare("SELECT id FROM categories WHERE slug = 'tech'").get()?.id;
const life = db.prepare("SELECT id FROM categories WHERE slug = 'life'").get()?.id;
const frontend = db.prepare("SELECT id FROM categories WHERE slug = 'frontend'").get()?.id;
const backend = db.prepare("SELECT id FROM categories WHERE slug = 'backend'").get()?.id;
const essay = db.prepare("SELECT id FROM categories WHERE slug = 'essay'").get()?.id;

const engineering = getOrCreateCategory('工程实践', 'engineering', tech, '把想法落到可维护的代码里', 3);
const reading = getOrCreateCategory('阅读笔记', 'reading', life, '读过的书与想清楚的事', 2);
const tools = getOrCreateCategory('效率工具', 'tools', tech, '顺手的工具与工作流', 4);

const tagIds = {
  nuxt: getOrCreateTag('Nuxt', 'nuxt', '#00dc82'),
  sqlite: getOrCreateTag('SQLite', 'sqlite', '#3b82f6'),
  design: getOrCreateTag('设计', 'design', '#a855f7'),
  daily: getOrCreateTag('日常', 'daily', '#f59e0b'),
  vue: getOrCreateTag('Vue', 'vue', '#42b883'),
  typescript: getOrCreateTag('TypeScript', 'typescript', '#3178c6'),
  css: getOrCreateTag('CSS', 'css', '#38bdf8'),
  performance: getOrCreateTag('性能', 'performance', '#ef4444'),
  node: getOrCreateTag('Node.js', 'nodejs', '#16a34a'),
  reading: getOrCreateTag('阅读', 'reading-notes', '#8b5cf6'),
  photography: getOrCreateTag('摄影', 'photography', '#ec4899'),
};

const articles = [
  {
    title: '把 Tailwind 用成一套设计系统',
    slug: 'tailwind-as-design-system',
    summary: '不是堆类名，而是先定义间距、颜色和层级，再让页面从同一套令牌里长出来。',
    cover: '/demo/cover-5.svg',
    category: frontend,
    tags: ['css', 'design'],
    views: 683,
    days: 1,
    content: `<p>Tailwind 最容易出现的问题，不是类名太长，而是每个人都在随手发明新的间距和颜色。要让它真正像一套设计系统，先把「令牌」收拢。</p>
<h2>先定三件事</h2>
<ul><li>间距只使用 4 的倍数，页面节奏自然统一；</li><li>颜色只保留主色、强调色和三级文本色；</li><li>圆角与阴影各有三档，不再临时加数值。</li></ul>
<h2>把重复组合抽成组件</h2>
<p>卡片、按钮、标签这类高频组合，用 Vue 组件封装，而不是在每个页面复制一长串 class。组件负责结构，Tailwind 负责微调。</p>
<blockquote>设计系统不是限制表达，而是把重复决策提前做完。</blockquote>
<pre><code>&lt;article class="rounded-2xl border border-black/6 bg-white p-5 shadow-sm"&gt;
  &lt;h3 class="text-[17px] font-semibold"&gt;...&lt;/h3&gt;
&lt;/article&gt;</code></pre>`,
  },
  {
    title: 'Nuxt 4 的目录结构到底改了什么',
    slug: 'nuxt4-directory-structure',
    summary: 'app/ 成为默认源码目录之后，~ 和 ~~ 的边界清楚了，服务端代码也更容易分层。',
    cover: '/demo/cover-6.svg',
    category: frontend,
    tags: ['nuxt', 'vue'],
    views: 541,
    days: 2,
    content: `<p>Nuxt 4 把应用源码收进 <code>app/</code>，一开始会觉得路径变长了，但边界反而更清楚。</p>
<h2>两个别名</h2>
<p><code>~</code> 指向 <code>app/</code>，<code>~~</code> 指向项目根目录。页面里引用组件用前者，服务端工具或共享类型用后者。</p>
<h2>服务端不再和页面混在一起</h2>
<p><code>server/api</code>、<code>server/utils</code>、<code>server/middleware</code> 各自负责一层，页面只关心数据形状，不直接碰 SQL。</p>
<blockquote>目录结构的目标不是好看，而是让新代码有唯一正确的位置。</blockquote>`,
  },
  {
    title: 'SQLite 在个人项目里的正确打开方式',
    slug: 'sqlite-in-personal-projects',
    summary: '一个文件、一次备份、一条 WAL，个人项目的数据层可以简单到不需要运维。',
    cover: '/demo/cover-7.svg',
    category: backend,
    tags: ['sqlite', 'performance'],
    views: 924,
    days: 4,
    content: `<p>个人项目最贵的不是服务器，是维护成本。SQLite 把数据层压缩成一个文件，备份就是复制。</p>
<h2>三行关键配置</h2>
<pre><code>PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;</code></pre>
<p>WAL 让读写并发更顺滑，NORMAL 在 WAL 下已经足够安全，busy_timeout 则避免偶发写锁直接报错。</p>
<h2>什么时候不适合</h2>
<p>多实例同时写、需要跨机器共享、写入量特别大时，还是应该换 Postgres。个人博客通常离这些场景很远。</p>`,
  },
  {
    title: '写给自己的代码评审清单',
    slug: 'code-review-checklist',
    summary: '在提交之前先问自己六个问题，能挡掉大部分「以后再改」的债务。',
    cover: '/demo/cover-8.svg',
    category: engineering,
    tags: ['node', 'performance'],
    views: 437,
    days: 5,
    content: `<p>没有团队的代码评审，也可以给自己留一份清单。它的作用不是挑错，而是让提交前的注意力有落点。</p>
<h2>提交前问六件事</h2>
<ol><li>这个改动有没有一个明确的失败场景？</li><li>错误路径有没有被处理，而不是只写 happy path？</li><li>命名能不能让下一个人少读三行代码？</li><li>有没有把临时调试代码带进去？</li><li>数据迁移能不能回滚？</li><li>这次改动有没有让构建变慢？</li></ol>
<blockquote>清单不是仪式，是把容易忘的事放到眼前。</blockquote>`,
  },
  {
    title: '一次图片上传链路的性能排查',
    slug: 'image-upload-performance',
    summary: '从分片、哈希到 sharp 转码，把一次上传拆开看，瓶颈往往不在网络。',
    cover: '/demo/cover-9.svg',
    category: engineering,
    tags: ['performance', 'node'],
    views: 768,
    days: 7,
    content: `<p>上传慢不一定是因为文件大。把链路拆成「读取、哈希、分片、转码、落盘」五段，分别计时，问题很快就浮出来。</p>
<h2>先量，再猜</h2>
<p>我们一开始以为是网络，实际耗时大头在服务端的图片转码。把 sharp 的并发降到 2，整体反而更稳定。</p>
<h2>几个有效的小改动</h2>
<ul><li>大文件分片，单片 5MB；</li><li>内容哈希去重，重复文件秒传；</li><li>转码队列限制并发，避免 CPU 打满。</li></ul>
<blockquote>性能优化最怕的是「感觉」，最好的是时间线。</blockquote>`,
  },
  {
    title: '用 CSS 画一张有呼吸感的背景',
    slug: 'breathing-css-background',
    summary: '渐变、噪点和缓慢移动的光斑，比一张大图更轻，也更容易跟着主题走。',
    cover: '/demo/cover-10.svg',
    category: frontend,
    tags: ['css', 'design'],
    views: 356,
    days: 8,
    content: `<p>背景不需要复杂。两三个径向渐变叠在一起，再加一点很慢的位移，页面就会有呼吸感。</p>
<h2>结构</h2>
<pre><code>.hero::before {
  background:
    radial-gradient(60% 60% at 20% 20%, #dbeafe, transparent),
    radial-gradient(50% 50% at 80% 30%, #ede9fe, transparent);
  animation: drift 18s ease-in-out infinite alternate;
}</code></pre>
<p>关键是「慢」和「低对比」。动得太快会抢正文的注意力，颜色太饱和则会让文字难以阅读。</p>`,
  },
  {
    title: '把阅读笔记放回博客里',
    slug: 'reading-notes-in-blog',
    summary: '书摘、批注和读完之后的几句话，放在自己的站点里，比散落在各个 App 更安心。',
    cover: '/demo/cover-11.svg',
    category: reading,
    tags: ['reading', 'daily'],
    views: 298,
    days: 11,
    content: `<p>阅读笔记最怕的是「收集了等于看过」。把笔记放回博客，反而会逼自己写完整。</p>
<h2>我的格式</h2>
<ul><li>书名与作者；</li><li>三到五条真正记住的观点；</li><li>一段自己的话，而不是摘抄。</li></ul>
<blockquote>笔记不是书的副本，是你和书之间发生的事。</blockquote>`,
  },
  {
    title: '我常用的五个命令行小工具',
    slug: 'five-cli-tools',
    summary: 'ripgrep、fd、jq、httpie、bat：把每天重复的小动作缩短几秒。',
    cover: '/demo/cover-12.svg',
    category: tools,
    tags: ['node', 'performance'],
    views: 612,
    days: 13,
    content: `<p>工具的价值不在于炫技，而在于把高频动作变短。下面五个是我几乎每天都会用到的。</p>
<h2>1. ripgrep</h2>
<p>比 grep 快，默认忽略 .gitignore，搜索代码非常顺手。</p>
<h2>2. fd</h2>
<p>找文件不用记复杂的 find 语法，<code>fd keyword</code> 就够了。</p>
<h2>3. jq</h2>
<p>看接口返回时，直接把 JSON 裁成自己关心的形状。</p>
<h2>4. httpie</h2>
<p>比 curl 更容易读，调试 API 时省很多引号。</p>
<h2>5. bat</h2>
<p>带语法高亮的 cat，看配置文件很舒服。</p>`,
  },
  {
    title: '周末去山里走了十公里',
    slug: 'weekend-hiking',
    summary: '没有信号的一天，反而把脑子里乱七八糟的事情理顺了。',
    cover: '/demo/cover-1.svg',
    category: essay,
    tags: ['daily', 'photography'],
    views: 186,
    days: 16,
    content: `<p>早上七点出发，山里还有雾。走到半山腰的时候，手机彻底没信号，反而松了一口气。</p>
<h2>路上的三件事</h2>
<p>看见一只停在石头上的鸟，听见溪水从脚边绕过去，还有一段很长很长的上坡。</p>
<blockquote>有些问题不需要解决，只需要走远一点再看。</blockquote>
<p>下山的时候天快黑了，腿很酸，但脑子是轻的。</p>`,
  },
  {
    title: '从零实现一个轻量搜索',
    slug: 'lightweight-search',
    summary: '不引入 Elasticsearch，用 SQLite 的 LIKE 和一点分词，也能把站内搜索做得够用。',
    cover: '/demo/cover-2.svg',
    category: backend,
    tags: ['sqlite', 'node'],
    views: 504,
    days: 19,
    content: `<p>站内搜索的需求通常很朴素：输入关键词，找到标题或正文里包含它的文章。这个量级不需要搜索引擎。</p>
<h2>先做能用的版本</h2>
<pre><code>SELECT id, title, summary FROM articles
WHERE status = 'published'
  AND (title LIKE ? OR content LIKE ?)
ORDER BY published_at DESC;</code></pre>
<h2>再补两个细节</h2>
<ul><li>把关键词按空格拆开，多个词分别匹配；</li><li>标题命中权重高于正文，排序时优先。</li></ul>
<p>等到数据量真的上来，再考虑 FTS5 或外部搜索服务。</p>`,
  },
  {
    title: '让后台表格更好用的几个细节',
    slug: 'better-admin-tables',
    summary: '固定操作列、空状态、加载骨架、超长内容 tooltip，都是很小的改动，但每天都受益。',
    cover: '/demo/cover-3.svg',
    category: engineering,
    tags: ['design', 'vue'],
    views: 472,
    days: 22,
    content: `<p>后台表格是每天都要用的界面，几个小细节就能明显减少摩擦。</p>
<h2>操作列固定在右侧</h2>
<p>列多的时候，横向滚动后还能直接点到编辑和删除，不用再滚回去。</p>
<h2>超长内容给 tooltip</h2>
<p>哈希、路径、标题这类内容很容易被宽度截断。鼠标移入时显示完整内容，比让用户复制到别处查看更直接。</p>
<h2>空状态要说人话</h2>
<p>「暂无数据」不如「还没有文章，先写一篇吧」。</p>`,
  },
  {
    title: '写作是整理思绪的慢动作',
    slug: 'writing-as-slow-motion',
    summary: '写下来不是为了输出，而是为了看清自己到底在想什么。',
    cover: '/demo/cover-4.svg',
    category: essay,
    tags: ['reading', 'daily'],
    views: 231,
    days: 26,
    content: `<p>有些想法在脑子里转得很快，一写下来就发现漏洞百出。写作的价值，大概就在这里。</p>
<h2>慢一点</h2>
<p>不急着给结论，先把看到的现象、自己的感受、可能的解释分开写。写着写着，真正的问题会自己浮出来。</p>
<blockquote>写作不是把想清楚的东西记下来，而是借写作想清楚。</blockquote>`,
  },
];

const insertArticle = db.prepare(`
  INSERT INTO articles (title, slug, summary, cover, content, category_id, author, status, is_top, views, published_at, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, '蓝云', 'published', 0, ?, ?, ?, ?)
`);
const insertArticleTag = db.prepare('INSERT OR IGNORE INTO article_tags (article_id, tag_id) VALUES (?, ?)');

let addedArticles = 0;
for (const item of articles) {
  const exists = db.prepare('SELECT id FROM articles WHERE slug = ?').get(item.slug);
  if (exists) continue;
  const time = stamp(item.days, 9 + (item.days % 8));
  const id = insertArticle.run(
    item.title,
    item.slug,
    item.summary,
    item.cover,
    item.content,
    item.category,
    item.views,
    time,
    time,
    time,
  ).lastInsertRowid;
  for (const tag of item.tags) insertArticleTag.run(id, tagIds[tag]);
  addedArticles += 1;
}

const links = [
  ['Nuxt', 'https://nuxt.com', '/avatar.svg', 'Nuxt 官方文档与生态', 1],
  ['Vue', 'https://vuejs.org', '/avatar.svg', '渐进式 JavaScript 框架', 2],
  ['Tailwind CSS', 'https://tailwindcss.com', '/avatar.svg', '原子化 CSS 框架', 3],
  ['SQLite', 'https://sqlite.org', '/avatar.svg', '世界上部署最广泛的数据库', 4],
];
for (const [name, url, avatar, description, sort] of links) {
  const exists = db.prepare('SELECT id FROM links WHERE url = ?').get(url);
  if (!exists) {
    db.prepare('INSERT INTO links (name, url, avatar, description, sort, visible) VALUES (?, ?, ?, ?, ?, 1)').run(
      name,
      url,
      avatar,
      description,
      sort,
    );
  }
}

const albums = [
  {
    name: '山野来信',
    description: '树影、溪流和走累了的下午',
    cover: '/demo/photo-2.svg',
    photos: ['/demo/photo-2.svg', '/demo/photo-3.svg', '/demo/photo-4.svg', '/demo/photo-5.svg'],
  },
  {
    name: '日常切片',
    description: '桌面、咖啡与一些没有主题的光',
    cover: '/demo/photo-5.svg',
    photos: ['/demo/photo-5.svg', '/demo/photo-6.svg', '/demo/photo-1.svg'],
  },
];
for (const album of albums) {
  let found = db.prepare('SELECT id FROM albums WHERE name = ?').get(album.name);
  if (!found) {
    const id = db
      .prepare('INSERT INTO albums (name, description, cover, sort) VALUES (?, ?, ?, ?)')
      .run(album.name, album.description, album.cover, 2).lastInsertRowid;
    found = { id };
  }
  const count = db.prepare('SELECT COUNT(*) AS total FROM photos WHERE album_id = ?').get(found.id).total;
  if (count === 0) {
    album.photos.forEach((url, index) => {
      db.prepare('INSERT INTO photos (album_id, url, name, description, sort) VALUES (?, ?, ?, ?, ?)').run(
        found.id,
        url,
        `照片 ${index + 1}`,
        album.description,
        index,
      );
    });
  }
}

// 阅读行为：清掉旧的 demo-* 会话后重建，保证可重复执行
db.prepare("DELETE FROM article_behaviors WHERE session_id LIKE 'demo-%'").run();
const published = db.prepare("SELECT id FROM articles WHERE status = 'published' ORDER BY id").all();
const insertBehavior = db.prepare(`
  INSERT INTO article_behaviors (article_id, session_id, ip, ua, progress, duration, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
let seed = 20261211;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
let behaviors = 0;
for (const article of published) {
  const sessions = 6 + Math.floor(rand() * 5);
  for (let i = 0; i < sessions; i += 1) {
    const progress = Math.min(100, 18 + Math.floor(rand() * 86));
    const duration = 35 + Math.floor(rand() * 520);
    const day = Math.floor(rand() * 7);
    const time = stamp(day, 8 + Math.floor(rand() * 12));
    insertBehavior.run(
      article.id,
      `demo-${article.id}-${i}`,
      `203.0.113.${10 + Math.floor(rand() * 200)}`,
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      progress,
      duration,
      time,
      time,
    );
    behaviors += 1;
  }
}

const summary = {
  addedArticles,
  totalArticles: db.prepare('SELECT COUNT(*) AS total FROM articles').get().total,
  totalCategories: db.prepare('SELECT COUNT(*) AS total FROM categories').get().total,
  totalTags: db.prepare('SELECT COUNT(*) AS total FROM tags').get().total,
  totalAlbums: db.prepare('SELECT COUNT(*) AS total FROM albums').get().total,
  demoBehaviors: behaviors,
};
console.log(JSON.stringify(summary, null, 2));
db.close();
