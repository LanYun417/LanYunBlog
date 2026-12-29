/**
 * 静态资源 URL 前缀（可在后台「站点设置」自定义，默认 uploads）。
 *
 * 设计要点：
 * - 物理目录始终是 data/uploads，改前缀只改访问 URL，不搬文件；
 * - 新前缀经 middleware 重写到 /uploads/... 路由，旧 /uploads/ 永久保留兼容；
 * - 改前缀时由 migrateUploadPrefix 在事务内批量替换数据库里已存的历史链接。
 */
import { readSetting } from './db';
import type { SiteSettings } from '#shared/types/blog';

export const DEFAULT_UPLOAD_PREFIX = 'uploads';

/** 与站点已有路由冲突的前缀禁止使用 */
const RESERVED_PREFIXES = new Set(['api', 'admin', 'auth', '_nuxt', '_ipx', 'demo', 'public', 'assets']);
const PREFIX_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/** 校验并返回规范前缀；非法值抛 400 */
export function normalizeUploadPrefix(value: unknown): string {
  const prefix = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!prefix) return DEFAULT_UPLOAD_PREFIX;
  if (!PREFIX_RE.test(prefix) || RESERVED_PREFIXES.has(prefix)) {
    throw createError({
      statusCode: 400,
      statusMessage: '静态资源前缀只能使用小写字母、数字与连字符（1-32 位，首尾非连字符），且不能与系统路径冲突',
    });
  }
  return prefix;
}

let cachedPrefix: string | null = null;

/** 读取当前生效的前缀（带进程内缓存，写设置时清除） */
export function getUploadPrefix(): string {
  if (cachedPrefix) return cachedPrefix;
  const saved = readSetting<Partial<SiteSettings>>('site', {});
  cachedPrefix = normalizeUploadPrefix(saved.uploadPrefix || DEFAULT_UPLOAD_PREFIX);
  return cachedPrefix;
}

export function clearUploadPrefixCache(): void {
  cachedPrefix = null;
}

/** 生成上传文件的访问地址 */
export function uploadUrl(relative: string): string {
  return `/${getUploadPrefix()}/${relative}`;
}

/** 可读前缀集合：当前前缀 + 旧默认 uploads（兼容未迁移的缓存页/外链） */
export function uploadUrlPrefixes(): string[] {
  const current = getUploadPrefix();
  return current === DEFAULT_UPLOAD_PREFIX ? [DEFAULT_UPLOAD_PREFIX] : [current, DEFAULT_UPLOAD_PREFIX];
}

/** 判断是否为站内上传地址，并返回相对文件路径（purpose/xxx.ext）；非上传地址返回 null */
export function uploadRelativeFromUrl(url: string): string | null {
  if (typeof url !== 'string') return null;
  const clean = url.split(/[?#]/)[0] ?? '';
  for (const prefix of uploadUrlPrefixes()) {
    const head = `/${prefix}/`;
    if (clean.startsWith(head)) {
      const relative = clean.slice(head.length);
      if (relative && !relative.includes('..')) return relative;
    }
  }
  return null;
}

/**
 * 改前缀时同步迁移数据库里已保存的历史链接（事务内一次性替换）。
 * 只替换带斜杠的 URL 片段 `/旧前缀/`，不会误伤 settings 里的 `uploadPrefix` 字段值本身。
 * 返回各表列更新的行数，便于后台反馈迁移结果。
 */
export function migrateUploadPrefix(oldPrefix: string, newPrefix: string): Record<string, number> {
  if (oldPrefix === newPrefix) return {};
  const from = `/${oldPrefix}/`;
  const to = `/${newPrefix}/`;

  const targets: Array<[string, string]> = [
    ['files', 'url'],
    ['articles', 'cover'],
    ['articles', 'content'],
    ['settings', 'value'],
    ['photos', 'url'],
    ['albums', 'cover'],
    ['links', 'avatar'],
    ['chat_messages', 'attachments'],
    ['chat_messages', 'content'],
  ];

  const db = useDb();
  const counts: Record<string, number> = {};
  db.exec('BEGIN');
  try {
    for (const [table, column] of targets) {
      const result = db
        .prepare(`UPDATE ${table} SET ${column} = REPLACE(${column}, ?, ?) WHERE ${column} LIKE ?`)
        .run(from, to, `%${from}%`);
      const changed = Number(result.changes ?? 0);
      if (changed) counts[`${table}.${column}`] = changed;
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return counts;
}
