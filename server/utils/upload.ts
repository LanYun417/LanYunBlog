import { createHash } from 'node:crypto';
import { createReadStream, existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { StoredFile } from '#shared/types/blog';

const MAX_SIZE = 20 * 1024 * 1024;

const EXTENSION_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8',
  zip: 'application/zip',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  woff2: 'font/woff2',
};

export const ALLOWED_EXTENSIONS = Object.keys(EXTENSION_MIME);

export function mimeOf(path: string): string {
  return EXTENSION_MIME[extname(path).slice(1).toLowerCase()] ?? 'application/octet-stream';
}

export interface UploadInput {
  filename?: string;
  type?: string;
  data: Buffer;
}

/** 可自动转 WebP 的位图格式（GIF 保留动画、SVG 是矢量，都不转） */
const CONVERTIBLE = new Set(['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'tif', 'avif']);
const WEBP_QUALITY = 82;

/**
 * 把位图转成 WebP。
 * 转换失败（格式异常、sharp 缺失）时返回 null，由调用方落回原始数据，
 * 保证上传不会因为转换而失败。
 */
async function toWebP(data: Buffer): Promise<{ buffer: Buffer } | null> {
  try {
    const { default: sharp } = await import('sharp');
    const buffer = await sharp(data, { animated: false }).webp({ quality: WEBP_QUALITY }).toBuffer();
    // 转换后反而更大就放弃（原图可能已是高效压缩）
    return buffer.length < data.length ? { buffer } : null;
  } catch {
    return null;
  }
}

/**
 * 上传用途目录：同内容哈希命名 + 用途分目录，
 * 形如 uploads/avatar/{sha1}.webp，不再带年月层（分类本身就是第一层）。
 */
export const UPLOAD_PURPOSES = ['avatar', 'cover', 'content', 'site', 'link', 'album', 'file'] as const;

export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const DEFAULT_PURPOSE: UploadPurpose = 'file';

/** 从请求值解析用途，非法值落回默认用途（文件管理） */
export function normalizePurpose(value: unknown): UploadPurpose {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (UPLOAD_PURPOSES as readonly string[]).includes(text) ? (text as UploadPurpose) : DEFAULT_PURPOSE;
}

/**
 * 保存上传文件：按用途分目录，文件名取内容哈希（秒传去重）。
 * 只允许白名单扩展名，且大小受 MAX_SIZE 限制，避免上传可执行脚本。
 * 位图统一转成 WebP，减少体积并统一格式。
 *
 * 同内容二次上传时文件已存在：跳过写盘并按已有记录直接返回（duplicated），
 * files.path 有唯一约束，天然适合按内容寻址。
 */
export async function saveUpload(input: UploadInput, purpose: UploadPurpose = DEFAULT_PURPOSE): Promise<StoredFile> {
  if (!input.data?.length) {
    throw createError({ statusCode: 400, statusMessage: '文件内容为空' });
  }
  if (input.data.length > MAX_SIZE) {
    throw createError({ statusCode: 413, statusMessage: '文件超过 20MB 限制' });
  }

  const original = (input.filename ?? '').split(/[\\/]/).pop() ?? '';
  const extension = extname(original).slice(1).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    throw createError({ statusCode: 415, statusMessage: `不支持的文件类型：${extension || '未知'}` });
  }

  // 位图尝试转 WebP；失败则保留原格式
  const converted = CONVERTIBLE.has(extension) ? await toWebP(input.data) : null;
  const payload = converted?.buffer ?? input.data;
  const storedExtension = converted ? 'webp' : extension;
  const mime = converted ? 'image/webp' : input.type || mimeOf(`x.${storedExtension}`);
  const name = original || `${createHash('sha1').update(payload).digest('hex')}.${storedExtension}`;

  // 内容哈希命名：同一份文件（转换结果一致）永远落在同一路径
  const hash = createHash('sha1').update(payload).digest('hex');
  const fileName = `${hash}.${storedExtension}`;
  const dir = join(useUploadDir(), purpose);
  const absolute = join(dir, fileName);
  const relative = `${purpose}/${fileName}`;
  const url = `/uploads/${relative}`;

  const db = useDb();
  const selectSql = 'SELECT id, name, path, url, mime, size, created_at AS createdAt FROM files WHERE path = ?';

  // 秒传：磁盘已有同内容文件，直接复用，不再写盘
  const reused = existsSync(absolute) ? (db.prepare(selectSql).get(relative) as StoredFile | undefined) : undefined;
  if (reused) {
    return { ...reused, duplicated: true };
  }

  ensureDir(dir);
  writeFileSync(absolute, payload);

  // 记录缺失（文件被手工清理过）时补一条，path 唯一约束不会冲突
  const result = db
    .prepare('INSERT INTO files (name, path, url, mime, size) VALUES (?, ?, ?, ?, ?)')
    .run(name, relative, url, mime, payload.length);

  return {
    id: Number(result.lastInsertRowid),
    name,
    path: relative,
    url,
    mime,
    size: payload.length,
    createdAt: new Date().toISOString(),
    duplicated: false,
  };
}

/** 解析上传目录内的绝对路径；越界直接拒绝 */
export function resolveUploadPath(relative: string): string | null {
  const base = resolve(useUploadDir());
  const target = resolve(base, normalize(relative));
  if (target !== base && !target.startsWith(base + sep)) return null;
  return existsSync(target) ? target : null;
}

export function deleteUpload(relative: string): void {
  const absolute = resolveUploadPath(relative);
  if (!absolute) return;
  try {
    unlinkSync(absolute);
  } catch {
    // 文件已被删除时保持幂等，数据库记录仍会清理
  }
}

export function openUpload(absolute: string): ReturnType<typeof createReadStream> {
  return createReadStream(absolute);
}
