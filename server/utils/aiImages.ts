/**
 * 多模态 AI：从文章 HTML 中提取图片，转成模型能读的 image_url 部件。
 *
 * 本地图片（/uploads/**、/demo/** 等 public 资源）读文件并转成 WebP data URL，
 * 避免外部模型访问不到本机地址；SVG 会被 sharp 栅格化。
 * 远端 http(s) 图片与 data: URL 直接透传。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { useUploadDir } from './db';
import { uploadRelativeFromUrl } from './uploadPrefix';

export interface AiImagePart {
  type: 'image_url';
  image_url: { url: string };
}

const MAX_IMAGES = 6;
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_URL_LENGTH = 2 * 1024 * 1024;
const MAX_TOTAL_LENGTH = 10 * 1024 * 1024;

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/** 从 HTML 里取出 img 的 src，按出现顺序去重 */
export function extractImageUrls(html: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const regex = /<img\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const src = decodeEntities(match[2]?.trim() ?? '');
    if (!src || seen.has(src)) continue;
    seen.add(src);
    result.push(src);
  }
  return result;
}

function localFile(src: string): string | null {
  const clean = decodeURIComponent(src.split(/[?#]/)[0] ?? '');
  if (!clean.startsWith('/')) return null;

  let base: string;
  let relative: string;
  const uploaded = uploadRelativeFromUrl(clean);
  if (uploaded) {
    base = useUploadDir();
    relative = uploaded;
  } else {
    base = resolve(process.cwd(), 'public');
    relative = clean.slice(1);
  }
  if (!relative || relative.includes('\0')) return null;

  const target = resolve(base, relative);
  if (target !== base && !target.startsWith(base + sep)) return null;
  try {
    return existsSync(target) && statSync(target).isFile() ? target : null;
  } catch {
    return null;
  }
}

async function normalizeImage(buffer: Buffer, mime: string): Promise<{ buffer: Buffer; mime: string }> {
  try {
    const { default: sharp } = await import('sharp');
    const out = await sharp(buffer, { animated: false })
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
    if (out.length < MAX_SOURCE_BYTES) return { buffer: out, mime: 'image/webp' };
  } catch {
    // 转换失败时退回原图（非图片/损坏文件会被下面过滤）
  }
  return { buffer, mime };
}

/** 单个图片地址转 OpenAI 兼容的 image_url 部件；本地 /uploads 图片读盘压缩为 WebP data URL */
export async function buildImagePartFromUrl(src: string): Promise<AiImagePart | null> {
  let url = '';

  if (src.startsWith('data:image/')) {
    url = src.length <= MAX_IMAGE_URL_LENGTH ? src : '';
  } else if (/^https?:\/\//i.test(src)) {
    url = src.length <= 2000 ? src : '';
  } else if (src.startsWith('/')) {
    const file = localFile(src);
    if (!file) return null;
    try {
      if (statSync(file).size > MAX_SOURCE_BYTES) return null;
      const original = readFileSync(file);
      const mime = MIME[extname(file).toLowerCase()] ?? '';
      if (!mime.startsWith('image/')) return null;
      const normalized = await normalizeImage(original, mime);
      url = `data:${normalized.mime};base64,${normalized.buffer.toString('base64')}`;
    } catch {
      return null;
    }
  }

  if (!url || url.length > MAX_TOTAL_LENGTH) return null;
  return { type: 'image_url', image_url: { url } };
}

/** 构造 OpenAI 兼容的 image_url 部件；非多模态或没有图片时返回空数组 */
export async function buildAiImageParts(html: string, multimodal: boolean): Promise<AiImagePart[]> {
  if (!multimodal || !html) return [];

  const parts: AiImagePart[] = [];
  let budget = MAX_TOTAL_LENGTH;

  for (const src of extractImageUrls(html).slice(0, MAX_IMAGES)) {
    const part = await buildImagePartFromUrl(src);
    if (!part || part.image_url.url.length > budget) continue;
    parts.push(part);
    budget -= part.image_url.url.length;
    if (parts.length >= MAX_IMAGES) break;
  }

  return parts;
}

/** 可当作文本读取的附件扩展名（代码/纯文本类） */
const TEXT_ATTACHMENT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'log',
  'yaml',
  'yml',
  'xml',
  'html',
  'htm',
  'css',
  'js',
  'ts',
  'vue',
  'py',
  'java',
  'go',
  'rs',
  'sql',
  'sh',
  'ini',
  'toml',
]);

/** 读取文本类附件的正文（截断到 maxChars）；非文本、超限或不存在返回空串 */
export function readAttachmentText(src: string, maxChars = 4000): string {
  if (!uploadRelativeFromUrl(src)) return '';
  const file = localFile(src);
  if (!file) return '';
  const extension = extname(file).slice(1).toLowerCase();
  if (!TEXT_ATTACHMENT_EXTENSIONS.has(extension)) return '';
  try {
    if (statSync(file).size > 1024 * 1024) return '';
    return readFileSync(file, 'utf8').slice(0, maxChars);
  } catch {
    return '';
  }
}
