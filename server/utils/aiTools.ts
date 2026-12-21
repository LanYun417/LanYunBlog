/**
 * AI 对话知识库工具：让模型在需要时自行检索博客文章数据库。
 *
 * 以 OpenAI function calling（tools）协议暴露两个工具：
 * - search_articles：按关键词搜索文章（标题/摘要/正文），返回列表与摘要；
 * - get_article：按 slug 或 id 读取文章完整正文（超长截断，避免撑爆上下文）。
 * 模型决定是否调用、调用几次；执行结果以 JSON 字符串回填给模型。
 */
import type { Article } from '#shared/types/blog';
import { getArticleById, getArticleBySlug } from './content';
import { useDb } from './db';

/** 单篇文章正文回填上限（字符）：够模型理解全文，又不至于挤占上下文 */
const MAX_ARTICLE_CHARS = 8000;
const MAX_SEARCH_LIMIT = 10;
const DEFAULT_SEARCH_LIMIT = 5;

/** 暴露给模型的工具定义（OpenAI tools 格式） */
export const ARTICLE_TOOLS: Array<Record<string, unknown>> = [
  {
    type: 'function',
    function: {
      name: 'search_articles',
      description:
        '按关键词搜索博客文章知识库。返回匹配文章的标题、slug、摘要、分类、标签、发布时间与链接。当用户询问博客里写过什么、某个主题的文章、或需要引用站内文章内容时，先调用此工具检索。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索关键词，多个词用空格分隔（命中任意词即可）' },
          limit: { type: 'number', description: '返回条数，1-10，默认 5' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_article',
      description:
        '读取某篇博客文章的完整正文内容。先用 search_articles 找到 slug 或 id 再调用，用于回答需要文章细节的问题。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '文章 slug（与 id 二选一）' },
          id: { type: 'number', description: '文章 id（与 slug 二选一）' },
        },
      },
    },
  },
];

function toText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** 去掉 Markdown 标记，截取一段纯文本摘要 */
function plainExcerpt(content: string, max = 140): string {
  return content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
    .replace(/[#>*`_~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

interface SearchRow {
  id: number;
  title: string;
  slug: string;
  summary: string;
  content: string;
  status: string;
  published_at: string | null;
  created_at: string;
  views: number;
  category_name: string | null;
  tag_names: string | null;
}

function searchArticles(args: Record<string, unknown>): unknown {
  const query = toText(args.query, 100);
  const limitRaw = Number(args.limit);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(MAX_SEARCH_LIMIT, Math.max(1, Math.round(limitRaw)))
    : DEFAULT_SEARCH_LIMIT;
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);

  const where: string[] = [];
  const params: Array<string | number> = [];
  for (const term of terms) {
    where.push('(a.title LIKE ? OR a.summary LIKE ? OR a.content LIKE ?)');
    const like = `%${term}%`;
    params.push(like, like, like);
  }
  // 标题命中的排前面，其次按发布时间倒序
  const orderBy = terms.length
    ? 'CASE WHEN a.title LIKE ? THEN 0 ELSE 1 END, COALESCE(a.published_at, a.created_at) DESC, a.id DESC'
    : 'COALESCE(a.published_at, a.created_at) DESC, a.id DESC';
  if (terms.length) params.push(`%${terms[0]}%`);

  const rows = useDb()
    .prepare(
      `SELECT a.id, a.title, a.slug, a.summary, a.content, a.status, a.published_at, a.created_at, a.views,
        c.name AS category_name,
        (SELECT GROUP_CONCAT(t.name, ' / ') FROM article_tags at JOIN tags t ON t.id = at.tag_id
         WHERE at.article_id = a.id) AS tag_names
       FROM articles a LEFT JOIN categories c ON c.id = a.category_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY ${orderBy}
       LIMIT ?`,
    )
    .all(...params, limit) as unknown as SearchRow[];

  return {
    total: rows.length,
    articles: rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary || plainExcerpt(row.content),
      status: row.status,
      category: row.category_name ?? '',
      tags: row.tag_names ? row.tag_names.split(' / ') : [],
      publishedAt: row.published_at ?? row.created_at,
      views: row.views,
      url: `/articles/${row.slug}`,
    })),
    hint: '如需文章细节或正文引用，请用 get_article 读取完整正文。',
  };
}

function getArticle(args: Record<string, unknown>): unknown {
  const slug = toText(args.slug, 200);
  const idNum = Number(args.id);
  let article: Article | null = null;
  if (slug) article = getArticleBySlug(slug, { includeDraft: true });
  else if (Number.isFinite(idNum) && idNum > 0) article = getArticleById(Math.round(idNum));
  if (!article) {
    return { error: '未找到对应文章，请先用 search_articles 确认 slug 或 id' };
  }
  return {
    id: article.id,
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    status: article.status,
    category: article.categoryName,
    tags: article.tags.map((tag) => tag.name),
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    views: article.views,
    url: `/articles/${article.slug}`,
    content: article.content.slice(0, MAX_ARTICLE_CHARS),
    truncated: article.content.length > MAX_ARTICLE_CHARS,
  };
}

/** 执行模型发起的工具调用，返回回填给模型的 JSON 字符串 */
export function executeArticleTool(name: string, rawArguments: string): string {
  let args: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(rawArguments || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      args = parsed as Record<string, unknown>;
    }
  } catch {
    // 参数不是合法 JSON：按空参数执行，由各工具自行兜底
  }
  try {
    if (name === 'search_articles') return JSON.stringify(searchArticles(args));
    if (name === 'get_article') return JSON.stringify(getArticle(args));
    return JSON.stringify({ error: `未知工具：${name}` });
  } catch (error) {
    return JSON.stringify({ error: error instanceof Error ? error.message : '工具执行失败' });
  }
}
