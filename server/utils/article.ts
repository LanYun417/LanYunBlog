import type { H3Event } from 'h3';
import type { Article } from '#shared/types/blog';

interface ArticleInput {
  title?: string;
  slug?: string;
  summary?: string;
  cover?: string;
  content?: string;
  categoryId?: number | null;
  author?: string;
  status?: string;
  isTop?: boolean;
  publishedAt?: string;
  tags?: number[];
}

function normalizeTags(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => Number(item)).filter((item) => Number.isInteger(item) && item > 0))];
}

/** 新建与编辑共用一套校验，避免两个接口的规则漂移 */
export async function upsertArticle(event: H3Event, id?: number): Promise<Article> {
  const body = await readJson<ArticleInput>(event);
  const db = useDb();

  const title = toStr(body.title);
  if (!title) throw createError({ statusCode: 400, statusMessage: '文章标题不能为空' });
  assertLength(title, 200, '标题');

  const slug = assertSlug(toStr(body.slug) || slugify(title, 'post'));
  assertUniqueSlug('articles', slug, id);

  const content = toStr(body.content);
  assertLength(content, 400_000, '正文');

  const summary = toStr(body.summary) || content.replace(/<[^>]+>/g, '').slice(0, 120);
  assertLength(summary, 300, '摘要');
  const status = body.status === 'draft' ? 'draft' : 'published';

  // 分类可以为空，但 Number(null) === 0 会伪造出一个不存在的分类 id，必须先判空
  const rawCategory: unknown = body.categoryId;
  const parsedCategory =
    rawCategory === null || rawCategory === undefined || rawCategory === '' ? NaN : Number(rawCategory);
  const categoryId = Number.isInteger(parsedCategory) && parsedCategory > 0 ? parsedCategory : null;

  const author = toStr(body.author) || getAuthor().nickname;
  const isTop = toBoolInt(body.isTop);

  const existing = id ? getArticleById(id) : null;
  if (id && !existing) notFound('文章不存在');

  const publishedAt =
    toStr(body.publishedAt) ||
    existing?.publishedAt ||
    (status === 'published' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null);

  let articleId = id ?? 0;

  if (articleId) {
    db.prepare(
      `UPDATE articles SET title = ?, slug = ?, summary = ?, cover = ?, content = ?, category_id = ?,
        author = ?, status = ?, is_top = ?, published_at = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`,
    ).run(title, slug, summary, toStr(body.cover), content, categoryId, author, status, isTop, publishedAt, articleId);
  } else {
    const result = db
      .prepare(
        `INSERT INTO articles (title, slug, summary, cover, content, category_id, author, status, is_top, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(title, slug, summary, toStr(body.cover), content, categoryId, author, status, isTop, publishedAt);
    articleId = Number(result.lastInsertRowid);
  }

  const tagIds = normalizeTags(body.tags);
  db.prepare('DELETE FROM article_tags WHERE article_id = ?').run(articleId);
  const attach = db.prepare('INSERT OR IGNORE INTO article_tags (article_id, tag_id) VALUES (?, ?)');
  for (const tagId of tagIds) attach.run(articleId, tagId);

  const saved = getArticleById(articleId);
  if (!saved) throw createError({ statusCode: 500, statusMessage: '文章保存后读取失败' });
  return saved;
}
