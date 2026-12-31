import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { H3Event } from 'h3';
import { getClientIp } from './log';
import { getCookie, setCookie } from 'h3';
import type {
  Album,
  Article,
  ArticleSummary,
  ArticleTag,
  AuthorSettings,
  Category,
  CategoryNode,
  Link,
  PagedResult,
  Photo,
  SiteSettings,
  SiteStats,
  StoredFile,
  Tag,
} from '#shared/types/blog';

const DEFAULT_SITE: SiteSettings = {
  name: 'lyblog',
  title: 'lyblog',
  banner: '/background.webp',
  logo: '',
  favicon: '/favicon.ico',
  keywords: '',
  description: '',
  footerText: '',
  icp: '',
  /** 备案号跳转地址：默认工信部，留空则不跳转 */
  icpUrl: 'https://beian.miit.gov.cn/',
  icpIcon: '',
  uploadPrefix: 'uploads',
  startDate: '',
  globalJs: '',
  globalCss: '',
  articleTypewriter: false,
  typewriterSpeed: 600,
};

const DEFAULT_AUTHOR: AuthorSettings = {
  nickname: '站长',
  avatar: '',
  bio: '',
  email: '',
  wechat: '',
  github: '',
  twitter: '',
  weibo: '',
  socialOrder: '',
};

interface ArticleRow {
  id: number;
  title: string;
  slug: string;
  summary: string;
  cover: string;
  content: string;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  author: string;
  status: string;
  is_top: number;
  views: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  tag_blob: string | null;
}

const ARTICLE_FIELDS = `
  a.id, a.title, a.slug, a.summary, a.cover, a.content, a.category_id, a.author, a.status,
  a.is_top, a.views, a.published_at, a.created_at, a.updated_at,
  c.name AS category_name, c.slug AS category_slug,
  (
    SELECT GROUP_CONCAT(t.name || char(31) || t.slug || char(31) || t.color, char(30))
    FROM article_tags at
    JOIN tags t ON t.id = at.tag_id
    WHERE at.article_id = a.id
  ) AS tag_blob
`;

/** 标签用不可见分隔符打包成一段字符串，避免多次查询造成的 N+1 */
function parseTags(blob: string | null): ArticleTag[] {
  if (!blob) return [];
  return blob.split('\u001e').map((chunk) => {
    const [name = '', slug = '', color = ''] = chunk.split('\u001f');
    return { name, slug, color };
  });
}

function mapArticle(row: ArticleRow): ArticleSummary {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    cover: row.cover,
    categoryId: row.category_id,
    categoryName: row.category_name ?? '',
    categorySlug: row.category_slug ?? '',
    author: row.author,
    status: row.status === 'draft' ? 'draft' : 'published',
    isTop: row.is_top === 1,
    views: row.views,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tags: parseTags(row.tag_blob),
  };
}

export function getSiteSettings(): SiteSettings {
  return { ...DEFAULT_SITE, ...readSetting<Partial<SiteSettings>>('site', {}) };
}

export function getAuthor(): AuthorSettings {
  const { socials: _legacySocials, ...stored } = readSetting<Partial<AuthorSettings> & { socials?: unknown }>(
    'author',
    {},
  );
  return { ...DEFAULT_AUTHOR, ...stored };
}

interface PublicTaxonomy {
  categories: Category[];
  tags: Tag[];
}

export function getSiteStats({ categories, tags }: PublicTaxonomy): SiteStats {
  const db = useDb();
  const published = db.prepare("SELECT COUNT(*) AS total FROM articles WHERE status = 'published'").get() as {
    total: number;
  };
  const views = db.prepare('SELECT COALESCE(SUM(views), 0) AS total FROM articles').get() as { total: number };

  const site = getSiteSettings();
  let runningDays = 0;
  if (site.startDate) {
    const start = new Date(site.startDate.replace(' ', 'T'));
    if (!Number.isNaN(start.getTime())) {
      runningDays = Math.max(0, Math.floor((Date.now() - start.getTime()) / 86_400_000));
    }
  }

  return {
    articles: published.total,
    categories: categories.length,
    tags: tags.length,
    views: views.total,
    runningDays,
  };
}

export function listCategories(): Category[] {
  const rows = useDb()
    .prepare(
      `SELECT c.id, c.name, c.slug, c.parent_id, c.description, c.sort,
        (SELECT COUNT(*) FROM articles a WHERE a.category_id = c.id AND a.status = 'published') AS article_count
       FROM categories c
       ORDER BY c.sort ASC, c.id ASC`,
    )
    .all() as Array<{
    id: number;
    name: string;
    slug: string;
    parent_id: number | null;
    description: string;
    sort: number;
    article_count: number;
  }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parent_id,
    description: row.description,
    sort: row.sort,
    articleCount: row.article_count,
  }));
}

export function getCategoryTree(flat: Category[] = listCategories()): CategoryNode[] {
  const map = new Map<number, CategoryNode>();
  for (const item of flat) map.set(item.id, { ...item, children: [] });

  const roots: CategoryNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function getCategoryBySlug(slug: string): Category | null {
  return listCategories().find((item) => item.slug === slug) ?? null;
}

export function listTags(): Tag[] {
  const rows = useDb()
    .prepare(
      `SELECT t.id, t.name, t.slug, t.color,
        (SELECT COUNT(*) FROM article_tags at JOIN articles a ON a.id = at.article_id
         WHERE at.tag_id = t.id AND a.status = 'published') AS article_count
       FROM tags t ORDER BY article_count DESC, t.id ASC`,
    )
    .all() as Array<{ id: number; name: string; slug: string; color: string; article_count: number }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    color: row.color,
    articleCount: row.article_count,
  }));
}

/** 分类页包含后代文章，因此有已发布文章的分类及其所有上级都应可见。 */
export function getPublicTaxonomy(): PublicTaxonomy {
  const categories = listCategories();
  const byId = new Map(categories.map((item) => [item.id, item]));
  const visible = new Set<number>();
  for (const category of categories) {
    if (!category.articleCount) continue;
    let node: Category | undefined = category;
    while (node && !visible.has(node.id)) {
      visible.add(node.id);
      node = node.parentId === null ? undefined : byId.get(node.parentId);
    }
  }
  return {
    categories: categories.filter((item) => visible.has(item.id)),
    tags: listTags().filter((tag) => tag.articleCount > 0),
  };
}

interface ListArticleOptions {
  page?: number;
  pageSize?: number;
  categorySlug?: string;
  categoryId?: number;
  tagSlug?: string;
  q?: string;
  /** 按发布日期筛选（YYYY-MM），用于归档页 */
  month?: string;
  day?: string;
  /** 热门榜按阅读次数排序，默认列表仍然置顶优先。 */
  sort?: 'views';
  includeDraft?: boolean;
  topOnly?: boolean;
  status?: 'draft' | 'published';
}

export function listArticles(options: ListArticleOptions = {}): PagedResult<ArticleSummary> {
  const db = useDb();
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(options.pageSize) || 10));
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (!options.includeDraft) where.push("a.status = 'published'");
  if (options.status) {
    where.push('a.status = ?');
    params.push(options.status);
  }
  if (options.topOnly) where.push('a.is_top = 1');

  if (options.categoryId) {
    where.push(`a.category_id IN (
      WITH RECURSIVE sub(id) AS (
        SELECT id FROM categories WHERE id = ?
        UNION ALL
        SELECT c.id FROM categories c JOIN sub s ON c.parent_id = s.id
      ) SELECT id FROM sub
    )`);
    params.push(options.categoryId);
  }

  if (options.categorySlug) {
    const category = getCategoryBySlug(options.categorySlug);
    if (!category) return { items: [], total: 0, page, pageSize };
    // 多级分类：命中父级时同时返回其所有后代分类的文章
    where.push(`a.category_id IN (
      WITH RECURSIVE sub(id) AS (
        SELECT id FROM categories WHERE id = ?
        UNION ALL
        SELECT c.id FROM categories c JOIN sub s ON c.parent_id = s.id
      ) SELECT id FROM sub
    )`);
    params.push(category.id);
  }

  if (options.tagSlug) {
    where.push('a.id IN (SELECT at.article_id FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE t.slug = ?)');
    params.push(options.tagSlug);
  }

  if (options.q) {
    where.push('(a.title LIKE ? OR a.summary LIKE ?)');
    params.push(`%${options.q}%`, `%${options.q}%`);
  }

  const month = options.month && /^\d{4}-\d{2}$/.test(options.month) ? options.month : undefined;
  if (month) {
    // 与归档索引使用同一日期字段，按原始发布日期分组，不做时区转换。
    const day = options.day && /^\d{2}$/.test(options.day) ? options.day : '';
    where.push(`substr(COALESCE(a.published_at, a.created_at), 1, ${day ? 10 : 7}) = ?`);
    params.push(day ? `${month}-${day}` : month);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = (
    db.prepare(`SELECT COUNT(*) AS total FROM articles a ${clause}`).get(...params) as {
      total: number;
    }
  ).total;

  // 归档按时间排列，置顶只影响常规文章列表。
  const priority = options.sort === 'views' ? 'a.views DESC, ' : month ? '' : 'a.is_top DESC, ';
  const rows = db
    .prepare(
      `SELECT ${ARTICLE_FIELDS}
       FROM articles a
       LEFT JOIN categories c ON c.id = a.category_id
       ${clause}
       ORDER BY ${priority}COALESCE(a.published_at, a.created_at) DESC, a.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as ArticleRow[];

  return { items: rows.map(mapArticle), total, page, pageSize };
}

export function getArticleBySlug(slug: string, options: { includeDraft?: boolean } = {}): Article | null {
  const row = useDb()
    .prepare(
      `SELECT ${ARTICLE_FIELDS}
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       WHERE a.slug = ? ${options.includeDraft ? '' : "AND a.status = 'published'"}`,
    )
    .get(slug) as ArticleRow | undefined;

  if (!row) return null;
  return { ...mapArticle(row), content: row.content };
}

export function getArticleById(id: number): Article | null {
  const row = useDb()
    .prepare(
      `SELECT ${ARTICLE_FIELDS}
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       WHERE a.id = ?`,
    )
    .get(id) as ArticleRow | undefined;

  if (!row) return null;
  return { ...mapArticle(row), content: row.content };
}

/**
 * 文章阅读量：每个访客对同一篇文章只计一次。
 *
 * 访客身份用长期 Cookie（lyblog-visitor，UUID，1 年有效）标识：
 * - 首次访问文章：INSERT OR IGNORE 成功 → views + 1，并下发 Cookie；
 * - 再次访问（无论刷新、隔天、换 UA）：唯一约束命中 → 不计数；
 * - 清除 Cookie / 隐私模式会退化为每次都计（与旧 IP+UA 口径一致）。
 * Cookie 在 SSR 详情接口里读写，前端零改动。
 */
const VISITOR_COOKIE = 'lyblog-visitor';
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function ensureVisitorId(event: H3Event): string {
  const existing = getCookie(event, VISITOR_COOKIE);
  if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
  const visitorId =
    globalThis.crypto?.randomUUID?.().replace(/-/g, '') ??
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 26)}`;
  setCookie(event, VISITOR_COOKIE, visitorId, {
    maxAge: VISITOR_COOKIE_MAX_AGE,
    path: '/',
    sameSite: 'lax',
  });
  return visitorId;
}

export function incrementViews(id: number, event?: H3Event): boolean {
  const db = useDb();
  // 无请求上下文（如内部脚本调用）时退化为直接计数
  if (!event) {
    db.prepare('UPDATE articles SET views = views + 1 WHERE id = ?').run(id);
    return true;
  }

  const visitorId = ensureVisitorId(event);
  const inserted = db
    .prepare(
      `INSERT OR IGNORE INTO article_views (article_id, visitor_id, ip)
       VALUES (?, ?, ?)`,
    )
    .run(id, visitorId, getClientIp(event));
  if (Number(inserted.changes ?? 0) === 0) return false;

  db.prepare('UPDATE articles SET views = views + 1 WHERE id = ?').run(id);
  return true;
}

export function getAdjacentArticles(article: ArticleSummary): {
  prev: ArticleSummary | null;
  next: ArticleSummary | null;
} {
  const db = useDb();
  const time = article.publishedAt ?? article.createdAt;

  const prevRow = db
    .prepare(
      `SELECT ${ARTICLE_FIELDS}
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND COALESCE(a.published_at, a.created_at) < ? AND a.id <> ?
       ORDER BY COALESCE(a.published_at, a.created_at) DESC LIMIT 1`,
    )
    .get(time, article.id) as ArticleRow | undefined;

  const nextRow = db
    .prepare(
      `SELECT ${ARTICLE_FIELDS}
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND COALESCE(a.published_at, a.created_at) > ? AND a.id <> ?
       ORDER BY COALESCE(a.published_at, a.created_at) ASC LIMIT 1`,
    )
    .get(time, article.id) as ArticleRow | undefined;

  return {
    prev: prevRow ? mapArticle(prevRow) : null,
    next: nextRow ? mapArticle(nextRow) : null,
  };
}

export function getArchives(): Array<{ month: string; count: number }> {
  return useDb()
    .prepare(
      `SELECT substr(COALESCE(published_at, created_at), 1, 7) AS month, COUNT(*) AS count
       FROM articles WHERE status = 'published'
       GROUP BY month ORDER BY month DESC`,
    )
    .all() as Array<{ month: string; count: number }>;
}

/** 日历统计整月，不受当前选中日期和文章分页影响。 */
export function getArchiveDays(month: string): Record<string, number> {
  const rows = useDb()
    .prepare(
      `SELECT substr(COALESCE(published_at, created_at), 9, 2) AS day, COUNT(*) AS count
       FROM articles WHERE status = 'published' AND substr(COALESCE(published_at, created_at), 1, 7) = ?
       GROUP BY day`,
    )
    .all(month) as Array<{ day: string; count: number }>;
  return Object.fromEntries(rows.map(({ day, count }) => [day, count]));
}

/** sitemap / RSS 专用：一次取出全部已发布文章的索引字段，不走分页 */
export interface PublishedArticleIndex {
  slug: string;
  title: string;
  summary: string;
  cover: string;
  categoryName: string;
  categorySlug: string;
  author: string;
  isTop: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export function listPublishedArticleIndex(): PublishedArticleIndex[] {
  return useDb()
    .prepare(
      `SELECT a.slug, a.title, a.summary, a.cover,
              COALESCE(c.name, '') AS categoryName, COALESCE(c.slug, '') AS categorySlug,
              COALESCE(a.author, '') AS author, a.is_top AS isTop,
              a.published_at AS publishedAt, a.updated_at AS updatedAt
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published'
       ORDER BY COALESCE(a.published_at, a.created_at) DESC`,
    )
    .all() as unknown as PublishedArticleIndex[];
}

export function listLinks(options: { includeHidden?: boolean } = {}): Link[] {
  const rows = useDb()
    .prepare(
      `SELECT id, name, url, avatar, description, email, sort, visible, created_at
       FROM links ${options.includeHidden ? '' : 'WHERE visible = 1'}
       ORDER BY sort ASC, id ASC`,
    )
    .all() as Array<{
    id: number;
    name: string;
    url: string;
    avatar: string;
    description: string;
    email: string;
    sort: number;
    visible: number;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    avatar: row.avatar,
    description: row.description,
    email: row.email ?? '',
    sort: row.sort,
    visible: row.visible === 1,
    createdAt: row.created_at,
  }));
}

export function listAlbums(): Album[] {
  const rows = useDb()
    .prepare(
      `SELECT al.*, (SELECT COUNT(*) FROM photos p WHERE p.album_id = al.id) AS photo_count
       FROM albums al ORDER BY al.sort ASC, al.id DESC`,
    )
    .all() as Array<{
    id: number;
    name: string;
    description: string;
    cover: string;
    sort: number;
    created_at: string;
    photo_count: number;
  }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    cover: row.cover,
    sort: row.sort,
    createdAt: row.created_at,
    photoCount: row.photo_count,
  }));
}

/**
 * 按照片 URL 解析文件大小（字节）：
 * - 上传图走 files 表记录（权威且避免重复 stat）
 * - demo/内置图片按 URL 拼 public 目录 stat
 * - 解析失败返回 0（不阻断列表）
 */
const photoSizeCache = new Map<string, { mtimeMs: number; size: number }>();

function photoFileSize(url: string): number {
  if (!url || !url.startsWith('/')) return 0;
  try {
    const db = useDb();
    const file = db.prepare('SELECT size FROM files WHERE url = ?').get(url) as { size: number } | undefined;
    if (file && typeof file.size === 'number') return file.size;

    const clean = (url.split(/[?#]/)[0] ?? '').replace(/^\/+/, '');
    if (!clean || clean.includes('..')) return 0;
    const absolute = resolve(process.cwd(), 'public', clean);
    const stat = statSync(absolute);
    if (!stat.isFile()) return 0;
    // 文件被更新后缓存失效
    const cached = photoSizeCache.get(url);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached.size;
    photoSizeCache.set(url, { mtimeMs: stat.mtimeMs, size: stat.size });
    return stat.size;
  } catch {
    return 0;
  }
}

export function getAlbum(id: number): { album: Album; photos: Photo[] } | null {
  const album = listAlbums().find((item) => item.id === id);
  if (!album) return null;

  const rows = useDb().prepare('SELECT * FROM photos WHERE album_id = ? ORDER BY sort ASC, id ASC').all(id) as Array<{
    id: number;
    album_id: number;
    url: string;
    name: string;
    description: string;
    sort: number;
    created_at: string;
  }>;

  const photos = rows.map((row) => ({
    id: row.id,
    albumId: row.album_id,
    url: row.url,
    name: row.name,
    description: row.description,
    sort: row.sort,
    createdAt: row.created_at,
    size: photoFileSize(row.url),
  }));

  return { album: { ...album, photoCount: photos.length }, photos };
}

/** 单相册模式：页面不再暴露相册概念，所有照片平铺返回 */
export function listAllPhotos(): Photo[] {
  const rows = useDb().prepare('SELECT * FROM photos ORDER BY sort ASC, id DESC').all() as Array<{
    id: number;
    album_id: number;
    url: string;
    name: string;
    description: string;
    sort: number;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    albumId: row.album_id,
    url: row.url,
    name: row.name,
    description: row.description,
    sort: row.sort,
    createdAt: row.created_at,
    size: photoFileSize(row.url),
  }));
}

/** 单相册模式的默认相册 id：上传照片时统一归到这里 */
export function defaultAlbumId(): number {
  const db = useDb();
  const row = db.prepare('SELECT id FROM albums ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
  if (row) return row.id;
  const result = db.prepare("INSERT INTO albums (name, description, sort) VALUES ('照片', '', 0)").run();
  return Number(result.lastInsertRowid);
}

export function listFiles(): StoredFile[] {
  const rows = useDb()
    .prepare('SELECT id, name, original_name, hash, path, url, mime, size, created_at FROM files ORDER BY id DESC')
    .all() as Array<{
    id: number;
    name: string;
    original_name: string;
    hash: string;
    path: string;
    url: string;
    mime: string;
    size: number;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    originalName: row.original_name,
    hash: row.hash,
    path: row.path,
    url: row.url,
    mime: row.mime,
    size: row.size,
    createdAt: row.created_at,
  }));
}
