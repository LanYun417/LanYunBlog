/**
 * 上传文件的响应输出（读盘 + 沙箱 CSP + 强制下载防护 + 缩略图缩放）。
 * 供 /uploads/[...path] 路由与自定义前缀 middleware 共用。
 *
 * 缩略图：请求 URL 可带 `?scale=0.1~1`（不含 1）按原图比例缩小，或 `?w=640`
 * 按目标宽度等比缩小（不放大，原图更小时直接返回原图），统一转 WebP 返回；
 * 都不传、超出范围、非位图（SVG / 非图片）直接返回原图。
 */
import { Readable } from 'node:stream';
import { getQuery, sendStream, type H3Event } from 'h3';
import { mimeOf, openUpload, resolveUploadPath } from './upload';

/** 下载侧需要对「可脚本化」类型加防护的类型清单（扩展名，小写无点） */
const SANDBOXED = new Set(['svg', 'html', 'htm', 'xhtml', 'xml']);
/** HTML/XML 有同源钓鱼面（伪造登录页），强制下载；SVG 常被正文内联，只禁脚本 */
const FORCE_DOWNLOAD = new Set(['html', 'htm', 'xhtml', 'xml']);

function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? '';
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
}

/** 缩略图缩放比例：仅 0.1 <= scale < 1 有效，其余返回 null（按原图处理） */
function parseScale(raw: unknown): number | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0.1 || value >= 1) return null;
  // 归一到两位小数，避免 0.30000000000000004 之类的缓存碎片
  return Math.round(value * 100) / 100;
}

/** 目标宽度：16~4096 的整数像素，其余返回 null（按原图处理） */
function parseWidth(raw: unknown): number | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  const width = Math.round(value);
  if (width < 16 || width > 4096) return null;
  return width;
}

/** 缩略图规格：按比例（scale）或按目标宽度（width）；w 优先于 scale */
type ThumbSpec = { kind: 'scale' | 'width'; value: number };

/** 进程内缩略图缓存（按最近使用排序，超上限淘汰最旧），减少重复 sharp 转码 */
const THUMB_CACHE_MAX = 300;
const thumbCache = new Map<string, Buffer>();

function cacheGet(key: string): Buffer | undefined {
  const hit = thumbCache.get(key);
  if (hit) {
    thumbCache.delete(key);
    thumbCache.set(key, hit);
  }
  return hit;
}

function cacheSet(key: string, value: Buffer): void {
  thumbCache.set(key, value);
  while (thumbCache.size > THUMB_CACHE_MAX) {
    const oldest = thumbCache.keys().next().value;
    if (oldest === undefined) break;
    thumbCache.delete(oldest);
  }
}

async function buildThumbnail(absolute: string, mime: string, spec: ThumbSpec): Promise<Buffer | null> {
  // SVG 是矢量、非图片不能缩放，直接返回原图
  if (!mime.startsWith('image/') || mime === 'image/svg+xml') return null;
  try {
    const { default: sharp } = await import('sharp');
    const pipeline = sharp(absolute, { animated: false });
    const meta = await pipeline.metadata();
    if (!meta.width && !meta.height) return null;
    let width: number | undefined;
    let height: number | undefined;
    if (spec.kind === 'width') {
      // 原图本身不比目标宽度大：不放大，直接返回原图（缩略图返回 null 走原图分支）
      if (!meta.width || meta.width <= spec.value) return null;
      width = spec.value;
    } else {
      width = meta.width ? Math.max(1, Math.round(meta.width * spec.value)) : undefined;
      height = !width && meta.height ? Math.max(1, Math.round(meta.height * spec.value)) : undefined;
    }
    return await pipeline
      .resize(width ? { width } : { height })
      .webp({ quality: 78 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function serveUpload(event: H3Event, relative: string): Promise<void> {
  const absolute = resolveUploadPath(relative);
  if (!absolute) return notFound('文件不存在');

  const mime = mimeOf(absolute);
  const query = getQuery(event);
  const width = parseWidth(query.w);
  const scale = parseScale(query.scale);
  const spec: ThumbSpec | null = width
    ? { kind: 'width', value: width }
    : scale
      ? { kind: 'scale', value: scale }
      : null;
  if (spec) {
    const key = `${relative}|${spec.kind}:${spec.value}`;
    let thumb = cacheGet(key);
    if (!thumb) {
      thumb = (await buildThumbnail(absolute, mime, spec)) ?? undefined;
      if (thumb) cacheSet(key, thumb);
    }
    if (thumb) {
      setHeader(event, 'Content-Type', 'image/webp');
      setHeader(event, 'Content-Length', thumb.length);
      setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
      return sendStream(event, Readable.from([thumb]));
    }
  }

  setHeader(event, 'Content-Type', mime);
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
  // SVG/HTML/XML 可内嵌脚本：直接访问 URL 时会在同源执行（存储型 XSS）。
  // 作为 <img> 引用不受影响，这里统一用沙箱 CSP 禁止脚本与外部资源；
  // HTML/XML 另有同源钓鱼面（伪造后台页面），额外强制下载。
  const extension = baseName(absolute);
  if (SANDBOXED.has(extension)) {
    setHeader(event, 'Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    if (FORCE_DOWNLOAD.has(extension)) {
      setHeader(event, 'Content-Disposition', 'attachment');
    }
  }
  return sendStream(event, openUpload(absolute));
}
