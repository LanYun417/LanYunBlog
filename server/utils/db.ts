import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * SQLite 连接采用单例：Nitro 在开发态会反复重建模块，必须把连接挂在 globalThis 上，
 * 否则热更新会不断打开新的文件句柄（Windows 下表现为 database is locked）。
 */
const DB_KEY = Symbol.for('lyblog.sqlite');

interface DbHolder {
  db: DatabaseSync | null;
}

const holder: DbHolder = ((globalThis as Record<symbol, unknown>)[DB_KEY] as DbHolder) ?? { db: null };
(globalThis as Record<symbol, unknown>)[DB_KEY] = holder;

/** 数据库与上传文件都放在同一个数据目录，便于整目录备份与迁移 */
export function useDataDir(): string {
  const config = useRuntimeConfig();
  const dir = resolve(process.cwd(), config.dataDir || './data');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export function useUploadDir(): string {
  const dir = join(useDataDir(), 'uploads');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  description TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  summary TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published',
  is_top INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_articles_category ON articles (category_id);
CREATE INDEX IF NOT EXISTS idx_articles_status_time ON articles (status, published_at DESC);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS article_tags (
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);

CREATE TABLE IF NOT EXISTS links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  -- 申请联系邮箱：仅后台可见，前台接口不返回，避免公开泄露
  email TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS albums (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL UNIQUE,
  hash TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  method TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  status INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  isp TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_request_logs_time ON request_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_logs_ip ON request_logs (ip);

CREATE TABLE IF NOT EXISTS login_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  success INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  isp TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_login_logs_time ON login_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS operation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  status INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  isp TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_operation_logs_time ON operation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operation_logs_action ON operation_logs (action);

/* 访客归属地：按 IP 去重独立记录，与请求日志解耦——清空日志后访客地域数据仍保留 */
CREATE TABLE IF NOT EXISTS visitor_locations (
  ip TEXT PRIMARY KEY,
  location TEXT NOT NULL DEFAULT '',
  isp TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 1,
  first_seen TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_visitor_locations_location ON visitor_locations (location);

/* 查询热点补索引：相册照片列表、标签反查文章、友链前台过滤、置顶排序 */
CREATE INDEX IF NOT EXISTS idx_photos_album ON photos (album_id, sort);
CREATE INDEX IF NOT EXISTS idx_article_tags_tag ON article_tags (tag_id);
CREATE INDEX IF NOT EXISTS idx_links_visible_sort ON links (visible, sort);
CREATE INDEX IF NOT EXISTS idx_articles_top_time ON articles (is_top DESC, published_at DESC);

/* 阅读行为：同一篇文章 + 同一访问会话只留一行，取最大进度与最长活跃时长 */
CREATE TABLE IF NOT EXISTS article_behaviors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  progress INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE (article_id, session_id)
);
CREATE INDEX IF NOT EXISTS idx_behaviors_article ON article_behaviors (article_id);
CREATE INDEX IF NOT EXISTS idx_behaviors_time ON article_behaviors (created_at DESC);

/* 文章阅读去重：每个访客 Cookie 对同一篇文章只计一次阅读 */
CREATE TABLE IF NOT EXISTS article_views (
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  visitor_id TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  PRIMARY KEY (article_id, visitor_id)
);
CREATE INDEX IF NOT EXISTS idx_article_views_visitor ON article_views (visitor_id);

/* 后台 AI 对话：会话 + 消息；summary 保存自动压缩的较早上下文，summarized_until 为已压缩的最后消息 id */
CREATE TABLE IF NOT EXISTS chat_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '新对话',
  model TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  summarized_until INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  reasoning TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  usage_source TEXT NOT NULL DEFAULT '',
  attachments TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_time ON chat_conversations (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages (conversation_id, id);
`;

export function useDb(): DatabaseSync {
  if (holder.db) return holder.db;

  const file = join(useDataDir(), 'lyblog.db');
  const db = new DatabaseSync(file);
  // WAL：读写并发（日志写入不阻塞页面查询）；NORMAL 在 WAL 下持久性足够且快得多
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  // 64MB 页缓存 + 256MB 内存映射：博客数据量下基本可全量缓存，查询走内存
  db.exec('PRAGMA cache_size = -65536;');
  db.exec('PRAGMA mmap_size = 268435456;');
  // 写锁等待 5s，避免并发写入直接报 SQLITE_BUSY
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);

  holder.db = db;
  seedIfEmpty(db);
  normalizeSingleAlbum(db);
  migrateLinksEmail(db);
  migrateFilesColumns(db);
  migrateChatMessageColumns(db);
  // 兼容「列已加但哈希是猜的」中间态：补算真实 sha1（无脏数据时为空转）
  backfillFileHashes(db);
  dedupFilesByHash(db);
  return db;
}

/**
 * links 表增量迁移（幂等）：补齐 email 列（早期表结构无此列）。
 * 老申请曾把邮箱拼在 description 尾部，这里顺带把「联系邮箱：xxx」抽出来，
 * 并从 description 移除，避免审核通过后邮箱在前台随描述公开。
 */
function migrateLinksEmail(db: DatabaseSync): void {
  const columns = (db.prepare('PRAGMA table_info(links)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!columns.includes('email')) {
    db.exec("ALTER TABLE links ADD COLUMN email TEXT NOT NULL DEFAULT ''");
  }
  // 把历史 description 里的「联系邮箱：xxx」抽到 email 列
  const rows = db.prepare("SELECT id, description FROM links WHERE description LIKE '%联系邮箱：%'").all() as Array<{
    id: number;
    description: string;
  }>;
  const update = db.prepare('UPDATE links SET email = ?, description = ? WHERE id = ?');
  for (const row of rows) {
    const match = row.description.match(/^(.*?)\s*·\s*联系邮箱：(\S+)$/);
    const email = match?.[2];
    const description = match?.[1];
    if (!email || description === undefined) continue;
    update.run(email, description, row.id);
  }
}

/**
 * chat_messages 表增量迁移（幂等）：
 * 补齐 duration_ms / prompt_tokens / completion_tokens 三列——
 * 记录每条回答的耗时与本轮 token 用量（含上下文占用），刷新后仍可展示。
 */
function migrateChatMessageColumns(db: DatabaseSync): void {
  const columns = (db.prepare('PRAGMA table_info(chat_messages)').all() as Array<{ name: string }>).map(
    (col) => col.name,
  );
  if (!columns.includes('duration_ms')) {
    db.exec('ALTER TABLE chat_messages ADD COLUMN duration_ms INTEGER NOT NULL DEFAULT 0');
  }
  if (!columns.includes('prompt_tokens')) {
    db.exec('ALTER TABLE chat_messages ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0');
  }
  if (!columns.includes('completion_tokens')) {
    db.exec('ALTER TABLE chat_messages ADD COLUMN completion_tokens INTEGER NOT NULL DEFAULT 0');
  }
  if (!columns.includes('usage_source')) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN usage_source TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.includes('attachments')) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN attachments TEXT NOT NULL DEFAULT '[]'");
  }
}

/**
 * files 表增量迁移（幂等）：
 * 1. 补齐 original_name / hash 两列（早期表结构只有 name/path/url/mime/size）；
 * 2. 已有记录补算真实内容哈希（读磁盘算 sha1）。
 *    注意：不能按文件名猜——老文件的命名是「时间戳+随机串」，只有较新的
 *    内容寻址文件才是 sha1；猜出来的假哈希会让秒传预检永远命中不到、也无法核对。
 */
function migrateFilesColumns(db: DatabaseSync): void {
  const columns = (db.prepare('PRAGMA table_info(files)').all() as Array<{ name: string }>).map((col) => col.name);
  if (!columns.includes('original_name')) {
    db.exec("ALTER TABLE files ADD COLUMN original_name TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.includes('hash')) {
    db.exec("ALTER TABLE files ADD COLUMN hash TEXT NOT NULL DEFAULT ''");
    backfillFileHashes(db);
  }
  // 索引放在补列之后：老库首次启动时列可能还不存在，先建索引会直接抛错
  db.exec('CREATE INDEX IF NOT EXISTS idx_files_hash ON files (hash)');
}

/**
 * 给 hash 为空或不是 40 位 sha1 的记录补算真实哈希。
 * 一次性开销：只在库里有历史脏数据时读盘，正常库这里是空转。
 */
function backfillFileHashes(db: DatabaseSync): void {
  const rows = db.prepare("SELECT id, path, hash FROM files WHERE hash = '' OR LENGTH(hash) <> 40").all() as Array<{
    id: number;
    path: string;
    hash: string;
  }>;
  if (!rows.length) return;

  const update = db.prepare('UPDATE files SET hash = ? WHERE id = ?');
  for (const row of rows) {
    const absolute = join(useUploadDir(), row.path);
    if (!existsSync(absolute)) continue;
    try {
      update.run(createHash('sha1').update(readFileSync(absolute)).digest('hex'), row.id);
    } catch {
      // 单个文件读取失败不影响启动；保持空哈希，列表展示为 -
    }
  }
}

/**
 * files 表按内容哈希去重（幂等）：同哈希仅保留最早一条记录，删除其余重复行。
 * 只清数据库记录、不删物理文件——正文/设置可能已直接引用旧路径的 /uploads/... URL，
 * 删文件会造成裂图；后续新上传统一走按哈希秒传，不会再产生重复记录。
 */
function dedupFilesByHash(db: DatabaseSync): void {
  db.exec(`
    DELETE FROM files
    WHERE LENGTH(hash) = 40
      AND id NOT IN (SELECT MIN(id) FROM files WHERE LENGTH(hash) = 40 GROUP BY hash)
  `);
}

/**
 * 单相册改造（幂等）：相册模块不再暴露「多相册」概念。
 * 历史数据若存在多个相册，把照片全部归并到最早创建的一个并删除其余；
 * 一个都没有时创建默认相册「照片」。
 */
function normalizeSingleAlbum(db: DatabaseSync): void {
  const albums = db.prepare('SELECT id FROM albums ORDER BY id ASC').all() as Array<{ id: number }>;
  if (!albums.length) {
    db.prepare("INSERT INTO albums (name, description, sort) VALUES ('照片', '', 0)").run();
    return;
  }
  const keep = albums[0]?.id;
  if (keep === undefined) return;
  if (albums.length > 1) {
    db.prepare('UPDATE photos SET album_id = ? WHERE album_id <> ?').run(keep, keep);
    db.prepare('DELETE FROM albums WHERE id <> ?').run(keep);
  }
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS total FROM articles').get() as { total: number };
  if (row.total > 0) return;

  const now = new Date();
  const iso = (offsetDays = 0): string => {
    const d = new Date(now);
    d.setDate(d.getDate() - offsetDays);
    return d.toISOString().slice(0, 19).replace('T', ' ');
  };

  const insertCategory = db.prepare(
    'INSERT INTO categories (name, slug, parent_id, description, sort) VALUES (?, ?, ?, ?, ?)',
  );
  const tech = insertCategory.run('技术', 'tech', null, '工程实践与技术笔记', 1).lastInsertRowid as number;
  const life = insertCategory.run('生活', 'life', null, '生活记录与随想', 2).lastInsertRowid as number;
  insertCategory.run('前端', 'frontend', tech, '浏览器、框架与交互', 1);
  insertCategory.run('后端', 'backend', tech, '服务端、数据库与运维', 2);
  insertCategory.run('随笔', 'essay', life, '想到哪写到哪', 1);

  const insertTag = db.prepare('INSERT INTO tags (name, slug, color) VALUES (?, ?, ?)');
  const tags = {
    nuxt: insertTag.run('Nuxt', 'nuxt', '#00dc82').lastInsertRowid as number,
    sqlite: insertTag.run('SQLite', 'sqlite', '#3b82f6').lastInsertRowid as number,
    design: insertTag.run('设计', 'design', '#a855f7').lastInsertRowid as number,
    life: insertTag.run('日常', 'daily', '#f59e0b').lastInsertRowid as number,
  };

  const insertArticle = db.prepare(`
    INSERT INTO articles (title, slug, summary, cover, content, category_id, author, status, is_top, views, published_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?)
  `);

  const articles: Array<{
    title: string;
    slug: string;
    summary: string;
    cover: string;
    content: string;
    category: number;
    top: number;
    views: number;
    days: number;
    tags: number[];
  }> = [
    {
      title: '用 Nuxt 4 和 SQLite 从零搭一个博客',
      slug: 'build-blog-with-nuxt4-sqlite',
      summary: '不依赖任何外部服务，一个进程、一个数据库文件，把写作、归档和展示都跑起来。',
      cover: '/demo/cover-1.svg',
      content: `<p>这个博客的核心诉求很简单：<strong>写得顺手，跑得便宜，改得动</strong>。所以最终选型收敛到两个东西：Nuxt 4 负责前后端一体的渲染，SQLite 负责数据。</p>
<h2>为什么是 SQLite</h2>
<p>个人博客的数据量以千为单位，SQLite 完全够用，而且它把「部署」简化成了一件事：拷一个文件。Node 24 内置了 <code>node:sqlite</code>，连原生模块编译都省了。</p>
<pre><code>import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('./data/lyblog.db');
db.exec('PRAGMA journal_mode = WAL;');</code></pre>
<h2>为什么不用现成的 CMS</h2>
<blockquote>别人的后台，永远差一个你要的字段。</blockquote>
<p>自己写后台的成本被 Nuxt 的文件路由和 Element Plus 的表格组件压得很低，反而是后期改一个字段、加一个筛选条件更自由。</p>
<h3>结构上的取舍</h3>
<ul>
  <li>前台用 Tailwind 手写，保证视觉统一；</li>
  <li>后台用 Element Plus，复杂表单和表格不用重复造轮子；</li>
  <li>数据访问集中在 <code>server/utils</code>，页面不直接碰 SQL。</li>
</ul>`,
      category: tech,
      top: 1,
      views: 128,
      days: 0,
      tags: [tags.nuxt, tags.sqlite],
    },
    {
      title: '单表实现多级分类的三种写法',
      slug: 'multi-level-category-single-table',
      summary: '邻接表、路径枚举与闭包表，个人项目里最划算的其实是第一种。',
      cover: '/demo/cover-2.svg',
      content: `<p>多级分类不一定要建多张表。把 <code>parent_id</code> 放在同一张表里，是成本最低、迁移最容易的方案。</p>
<h2>邻接表模型</h2>
<pre><code>CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id INTEGER REFERENCES categories(id)
);</code></pre>
<p>读取时用一次递归查询，或者在应用层把扁平列表组装成树。个人博客的分类层级通常不超过三层，应用层组装的性能完全够。</p>
<h2>什么时候该换方案</h2>
<p>当你要频繁查询「某节点下的所有后代」时，邻接表需要递归。这时候可以考虑路径枚举（<code>path = '/1/3/7'</code>），用 <code>LIKE 'path%'</code> 一次查完。</p>
<blockquote>先让它能跑，再让它变快。分类表几乎不会成为瓶颈。</blockquote>`,
      category: tech,
      top: 0,
      views: 86,
      days: 3,
      tags: [tags.sqlite, tags.design],
    },
    {
      title: '后台不需要用户系统',
      slug: 'admin-without-user-system',
      summary: '一个人写博客，最合理的权限模型就是「知道密码就能进」。',
      cover: '/demo/cover-3.svg',
      content: `<p>给个人博客做用户、角色、权限，是典型的过度设计。真正的需求只有一条：<strong>别人进不来</strong>。</p>
<h2>密码 + 签名 Cookie</h2>
<p>登录时校验密码，成功后下发一个 HMAC 签名的 Cookie，服务端每个管理接口都验签。没有数据库表、没有会话存储，也不需要清理过期数据。</p>
<pre><code>const token = exp + '.' + hmac(secret, exp);</code></pre>
<h2>还需要的两件小事</h2>
<ul>
  <li>登录失败限流：同一 IP 十分钟内超过 5 次直接拒绝；</li>
  <li>密码只从环境变量读取，不写进代码。</li>
</ul>`,
      category: tech,
      top: 0,
      views: 54,
      days: 6,
      tags: [tags.nuxt],
    },
    {
      title: '把博客当成一件家具',
      slug: 'blog-as-furniture',
      summary: '它不必增长，不必变现，只需要在那里，随时能坐下。',
      cover: '/demo/cover-4.svg',
      content: `<p>写博客这件事，最怕的是把它当成一个「产品」。产品要增长、要留存、要转化，于是写着写着就开始怀疑：没人看，为什么还要写。</p>
<p>但博客更像一件家具。你不会要求一把椅子带来用户增长，你只是需要它在那里。</p>
<h2>于是规则变简单了</h2>
<ul>
  <li>想写就写，不追热点；</li>
  <li>排版舒服比功能齐全重要；</li>
  <li>数据放在自己手里，随时能搬走。</li>
</ul>
<blockquote>记录本身就是意义，不必额外赋予。</blockquote>`,
      category: life,
      top: 0,
      views: 41,
      days: 10,
      tags: [tags.life],
    },
  ];

  const insertArticleTag = db.prepare('INSERT INTO article_tags (article_id, tag_id) VALUES (?, ?)');

  for (const item of articles) {
    const result = insertArticle.run(
      item.title,
      item.slug,
      item.summary,
      item.cover,
      item.content,
      item.category,
      'LanYun',
      item.top,
      item.views,
      iso(item.days),
      iso(item.days),
      iso(item.days),
    );
    const articleId = result.lastInsertRowid as number;
    for (const tagId of item.tags) insertArticleTag.run(articleId, tagId);
  }

  const insertLink = db.prepare('INSERT INTO links (name, url, avatar, description, sort) VALUES (?, ?, ?, ?, ?)');
  insertLink.run('Nuxt', 'https://nuxt.com', '', 'Vue 全栈框架', 1);
  insertLink.run('Vue.js', 'https://cn.vuejs.org', '', '渐进式 JavaScript 框架', 2);
  insertLink.run('MDN', 'https://developer.mozilla.org/zh-CN', '', 'Web 开发文档', 3);
  insertLink.run('ima 知识库', 'https://ima.qq.com', '', '个人知识管理', 4);

  const insertAlbum = db.prepare('INSERT INTO albums (name, description, cover, sort) VALUES (?, ?, ?, ?)');
  const albumA = insertAlbum.run('城市碎片', '走在路上随手拍下的光', '/demo/photo-1.svg', 1).lastInsertRowid as number;
  const albumB = insertAlbum.run('日常静物', '桌面上偶尔好看的角落', '/demo/photo-5.svg', 2).lastInsertRowid as number;

  const insertPhoto = db.prepare('INSERT INTO photos (album_id, url, name, description, sort) VALUES (?, ?, ?, ?, ?)');
  const photoNames = [
    '清晨的街角',
    '午后的窗',
    '傍晚的天台',
    '雨后的路灯',
    '桌上的书',
    '一杯冷掉的咖啡',
    '旧相机',
    '窗边的绿',
  ];
  photoNames.forEach((name, index) => {
    const albumId = index < 4 ? albumA : albumB;
    const url = `/demo/photo-${(index % 6) + 1}.svg`;
    insertPhoto.run(albumId, url, name, '', index + 1);
  });

  const site = {
    name: 'LanYun',
    banner: '/background.webp',
    title: '蓝云博客',
    logo: '/logo.svg',
    favicon: '/favicon.ico',
    keywords: 'Nuxt, Vue, 前端, 博客, 个人站点',
    description: '无数普通人中的一个，记录技术、生活与一些没想明白的事。',
    footerText: '用 Nuxt 4 与 SQLite 手工搭建',
    icp: '',
    icpUrl: 'https://beian.miit.gov.cn/',
    icpIcon: '',
    uploadPrefix: 'uploads',
    startDate: '2024-01-01',
    globalJs: '',
    globalCss: '',
  };

  const author = {
    nickname: 'LanYun',
    avatar: '/avatar.svg',
    bio: '无数普通人中的一个',
    email: 'hi@example.com',
    wechat: '',
    github: 'https://github.com',
    twitter: '',
    weibo: '',
  };

  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  insertSetting.run('site', JSON.stringify(site));
  insertSetting.run('author', JSON.stringify(author));
}

/** 读取 JSON 结构化的配置项，缺失时返回默认值 */
export function readSetting<T>(key: string, fallback: T): T {
  const row = useDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function writeSetting(key: string, value: unknown): void {
  useDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(value));
}

/** 保证目录存在（上传按年月分目录时使用） */
export function ensureDir(path: string): void {
  if (!existsSync(path)) mkdirSync(path, { recursive: true });
}

export function resolveDataPath(...segments: string[]): string {
  return dirname(join(useDataDir(), ...segments));
}
