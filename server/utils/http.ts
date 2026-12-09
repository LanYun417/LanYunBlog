import type { H3Event } from 'h3';

export function toStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return fallback;
}

export function toInt(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

export function toBoolInt(value: unknown): number {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

/** 生成 URL 友好的 slug：保留字母数字与连字符，中文标题则回退为带时间戳的短 slug */
export function slugify(input: string, fallbackPrefix = 'item'): string {
  const base = input
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    // 纯中文无法直接作为 slug，避免生成一长串百分号编码
    .replace(/[^\p{ASCII}]/gu, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  if (base) return base;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function assertSlug(slug: string): string {
  const clean = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!clean) throw createError({ statusCode: 400, statusMessage: 'slug 不能为空，且只能包含字母、数字与连字符' });
  return clean;
}

/** 同一张表内 slug 必须唯一；编辑时排除自身 */
export function assertUniqueSlug(table: 'articles' | 'categories', slug: string, excludeId?: number): void {
  const row = useDb()
    .prepare(`SELECT id FROM ${table} WHERE slug = ? ${excludeId ? 'AND id <> ?' : ''}`)
    .get(...(excludeId ? [slug, excludeId] : [slug])) as { id: number } | undefined;
  if (row) throw createError({ statusCode: 409, statusMessage: `slug「${slug}」已被占用` });
}

export async function readJson<T = Record<string, unknown>>(event: H3Event): Promise<T> {
  const body = await readBody(event);
  if (!body || typeof body !== 'object') {
    throw createError({ statusCode: 400, statusMessage: '请求体必须是 JSON 对象' });
  }
  return body as T;
}

export function paginationFrom(event: H3Event): { page: number; pageSize: number } {
  const query = getQuery(event);
  return {
    page: Math.max(1, toInt(query.page, 1)),
    pageSize: Math.min(100, Math.max(1, toInt(query.pageSize, 10))),
  };
}

/** 富文本与脚本类字段限制长度，避免误贴超大内容拖垮 SQLite 与页面 */
export function assertLength(value: string, max: number, label: string): void {
  if (value.length > max) {
    throw apiError(`${label} 超过 ${max} 字符限制`, 413);
  }
}

/**
 * 统一格式的错误抛出（{ code, message, data: null }）。
 * HTTP 状态码与业务码一致，响应体由 createError 的 data 字段承载。
 */
export function notFound(message = '资源不存在'): never {
  throw apiError(message, 404);
}

/** 未登录 / 会话失效 */
export function unauthorized(message = '登录已失效，请重新登录'): never {
  throw apiError(message, 401);
}

/** 权限不足 */
export function forbidden(message = '没有操作权限'): never {
  throw apiError(message, 403);
}
