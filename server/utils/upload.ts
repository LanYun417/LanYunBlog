import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import type { WriteStream } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import type { StoredFile, UploadMode } from '#shared/types/blog';

/**
 * 上传工具：内容寻址（sha1）+ 秒传去重 + 分片上传。
 *
 * 安全边界（用户明确要求「不限大小和格式」之后的底线）：
 * - 不限大小：分片上传天然无上限；直传也不再设 MAX_SIZE
 * - 不限格式：取消扩展名白名单，但原文件名只取最后一段并做字符净化，
 *   防止路径穿越；下载侧（routes/uploads）对可脚本化类型（svg/html/xml）
 *   挂沙箱 CSP + attachment，避免存储型 XSS
 */

const EXTENSION_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  markdown: 'text/markdown; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  log: 'text/plain; charset=utf-8',
  json: 'application/json; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  yaml: 'text/yaml; charset=utf-8',
  yml: 'text/yaml; charset=utf-8',
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  ts: 'text/plain; charset=utf-8',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  gz: 'application/gzip',
  tar: 'application/x-tar',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  flv: 'video/x-flv',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  aac: 'audio/aac',
  m4a: 'audio/mp4',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  exe: 'application/octet-stream',
  apk: 'application/vnd.android.package-archive',
  dmg: 'application/x-apple-diskimage',
  iso: 'application/x-iso9660-image',
};

export function mimeOf(path: string): string {
  return EXTENSION_MIME[extname(path).slice(1).toLowerCase()] ?? 'application/octet-stream';
}

/** 下载侧需要对「可脚本化」类型加沙嵩 + 强制下载，防存储型 XSS */
export const SANDBOXED_EXTENSIONS = new Set(['svg', 'html', 'htm', 'xhtml', 'xml']);

export function isSandboxed(relative: string): boolean {
  return SANDBOXED_EXTENSIONS.has(extname(relative).slice(1).toLowerCase());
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
 * 把位图转成 WebP（可顺便裁成固定展示尺寸）。
 * 转换失败（格式异常、sharp 缺失）时返回 null，由调用方落回原始数据，
 * 保证上传不会因为转换而失败。
 *
 * lossless=true 时用无损编码，且忽略「变大就放弃」的兜底（用户主动选择无损）。
 */
async function toWebP(
  data: Buffer,
  force = false,
  size?: { width: number; height: number },
  lossless = false,
): Promise<{ buffer: Buffer } | null> {
  try {
    const { default: sharp } = await import('sharp');
    let pipeline = sharp(data, { animated: false });
    if (size) pipeline = pipeline.resize({ width: size.width, height: size.height, fit: 'cover' });
    const buffer = await pipeline.webp({ quality: WEBP_QUALITY, lossless }).toBuffer();
    // 固定尺寸的展示图强制转换；其他用途转换后反而更大就放弃（原图可能已是高效压缩）
    return force || lossless || buffer.length < data.length ? { buffer } : null;
  } catch {
    return null;
  }
}

/** 需要强制 WebP 的位图格式（含 SVG 栅格化） */
const COVER_CONVERTIBLE = new Set([...CONVERTIBLE, 'svg', 'gif']);

/**
 * 统一展示图尺寸：这些用途会强制转 WebP 并裁成固定尺寸，既保证页面视觉一致，
 * 也让 OG 分享图能声明准确的宽高（unhead 要求 og:image 带 width/height）。
 */
const PURPOSE_RESIZE: Partial<Record<UploadPurpose, { width: number; height: number }>> = {
  cover: { width: 1600, height: 900 },
  banner: { width: 2560, height: 1440 },
  avatar: { width: 256, height: 256 },
};

/**
 * 上传用途目录：同内容哈希命名 + 用途分目录，
 * 形如 uploads/file/{sha1}.webp，不再带年月层（分类本身就是第一层）。
 */
export const UPLOAD_PURPOSES = ['avatar', 'cover', 'banner', 'content', 'site', 'link', 'album', 'file'] as const;

export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const DEFAULT_PURPOSE: UploadPurpose = 'file';

/** 从请求值解析用途，非法值落回默认用途（文件管理） */
export function normalizePurpose(value: unknown): UploadPurpose {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (UPLOAD_PURPOSES as readonly string[]).includes(text) ? (text as UploadPurpose) : DEFAULT_PURPOSE;
}

/* 上传处理模式：默认有损 WebP / 无损 WebP / 原图原格式（类型见 shared/types/blog.ts） */
export const UPLOAD_MODES = ['default', 'lossless', 'original'] as const;

/** 解析上传模式，非法值落回默认 */
export function normalizeUploadMode(value: unknown): UploadMode {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (UPLOAD_MODES as readonly string[]).includes(text) ? (text as UploadMode) : 'default';
}

/**
 * 取文件名的最后一段并做字符净化。
 * 不限格式不代表放任路径穿越：`../../x.png`、绝对路径、控制字符一律剥掉。
 */
export function safeBasename(filename: string | undefined): string {
  const raw = (filename ?? '').split(/[\\/]/).pop() ?? '';
  // 去掉 Windows 保留字符与不可见控制字符（\u0000-\u001f），保留中文与常用符号
  // eslint-disable-next-line no-control-regex -- 必须过滤控制字符，防止文件名注入
  return raw.replace(/[\u0000-\u001f<>:"|?*]/g, '').trim();
}

/** 从原文件名取扩展名（小写，不含点） */
export function extensionOf(original: string): string {
  return extname(original).slice(1).toLowerCase();
}

/**
 * 保存上传文件：按用途分目录，文件名取内容哈希（秒传去重）。
 * 不限大小、不限格式；扩展名仅用于决定 MIME 与是否转 WebP。
 *
 * 同内容二次上传时文件已存在：跳过写盘并按已有记录直接返回（duplicated），
 * files.path 有唯一约束，天然适合按内容寻址。
 */
export async function saveUpload(
  input: UploadInput,
  purpose: UploadPurpose = DEFAULT_PURPOSE,
  originalName?: string,
  mode: UploadMode = 'default',
): Promise<StoredFile> {
  if (!input.data?.length) {
    throw createError({ statusCode: 400, statusMessage: '文件内容为空' });
  }

  const original = safeBasename(originalName ?? input.filename);
  if (!original) {
    throw createError({ statusCode: 400, statusMessage: '文件名无效' });
  }
  const extension = extensionOf(original) || extensionOf(input.filename ?? '') || 'bin';

  /*
   * 图片处理按上传模式：
   * - original：完全跳过转换，原图原格式上传（含 GIF 动画 / SVG 矢量）；
   * - lossless：转无损 WebP，即使体积大于原图也采用（用户主动选择）；
   * - default：有损 WebP（质量 82），转换后体积变大则放弃；封面等固定用途强制裁切。
   */
  const resize = PURPOSE_RESIZE[purpose];
  const forceWebP = Boolean(resize);
  const convertible = forceWebP ? COVER_CONVERTIBLE : CONVERTIBLE;
  let converted: { buffer: Buffer } | null = null;
  if (mode !== 'original' && convertible.has(extension)) {
    converted = await toWebP(input.data, forceWebP, resize, mode === 'lossless');
  }
  const payload = converted?.buffer ?? input.data;
  const storedExtension = converted ? 'webp' : extension;
  const mime = converted ? 'image/webp' : input.type || mimeOf(`x.${storedExtension}`);

  // 内容哈希命名：同一份文件（转换结果一致）永远落在同一路径
  const hash = createHash('sha1').update(payload).digest('hex');
  const fileName = `${hash}.${storedExtension}`;
  const dir = join(useUploadDir(), purpose);
  const absolute = join(dir, fileName);
  const relative = `${purpose}/${fileName}`;
  const url = uploadUrl(relative);

  const db = useDb();

  // 全局按内容哈希秒传：同内容无论用途/扩展名都复用已有记录，不再各存一份
  const reused = reusableByHash(hash, payload);
  if (reused) {
    // 老记录可能缺 original_name，补上当前原名，展示更友好
    if (original && !reused.originalName) {
      db.prepare('UPDATE files SET original_name = ?, name = ? WHERE id = ?').run(original, original, reused.id);
      reused.originalName = original;
      reused.name = original;
    }
    return { ...reused, duplicated: true };
  }

  ensureDir(dir);
  writeFileSync(absolute, payload);

  // 记录缺失（文件被手工清理过）时补一条，path 唯一约束不会冲突
  const result = db
    .prepare('INSERT INTO files (name, original_name, path, hash, url, mime, size) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(original, original, relative, hash, url, mime, payload.length);

  return {
    id: Number(result.lastInsertRowid),
    name: original,
    originalName: original,
    path: relative,
    hash,
    url,
    mime,
    size: payload.length,
    createdAt: new Date().toISOString(),
    duplicated: false,
  };
}

/** 按内容哈希查秒传记录：前端上传前预检，命中即「秒传」 */
export function findUploadByHash(hash: string): StoredFile | undefined {
  if (!hash) return undefined;
  const db = useDb();
  return db
    .prepare(
      `SELECT id, name, original_name AS originalName, path, hash, url, mime, size, created_at AS createdAt
       FROM files WHERE hash = ? ORDER BY id ASC LIMIT 1`,
    )
    .get(hash) as StoredFile | undefined;
}

/**
 * 按内容哈希查可复用记录（跨用途去重）：
 * - 命中且磁盘文件存在：直接复用，不再写盘、不再新增文件记录；
 * - 命中但磁盘文件被手工清理过：把本次内容补写回原路径再复用，避免产生重复记录。
 */
function reusableByHash(hash: string, payload: Buffer): StoredFile | undefined {
  const existing = findUploadByHash(hash);
  if (!existing) return undefined;
  const absolute = resolveUploadPath(existing.path);
  if (!absolute) return undefined;
  if (!existsSync(absolute)) {
    ensureDir(dirname(absolute));
    writeFileSync(absolute, payload);
  }
  return existing;
}

/**
 * AI 对话附件专用临时上传：
 * 只按内容哈希落盘到 uploads/chat/，不写 files 表（不进文件管理、不长期保存），
 * 每次上传顺带清理超过 7 天未使用的临时文件。
 */
const CHAT_UPLOAD_PURPOSE = 'chat';
const CHAT_UPLOAD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface ChatUploadFile {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export async function saveChatUpload(input: UploadInput, originalName?: string): Promise<ChatUploadFile> {
  if (!input.data?.length) {
    throw createError({ statusCode: 400, statusMessage: '文件内容为空' });
  }
  const original = safeBasename(originalName ?? input.filename);
  if (!original) {
    throw createError({ statusCode: 400, statusMessage: '文件名无效' });
  }
  const extension = extensionOf(original) || extensionOf(input.filename ?? '') || 'bin';
  const converted = CONVERTIBLE.has(extension) ? await toWebP(input.data, false) : null;
  const payload = converted?.buffer ?? input.data;
  const storedExtension = converted ? 'webp' : extension;
  const mime = converted ? 'image/webp' : input.type || mimeOf(`x.${storedExtension}`);

  const hash = createHash('sha1').update(payload).digest('hex');
  const fileName = `${hash}.${storedExtension}`;
  const dir = join(useUploadDir(), CHAT_UPLOAD_PURPOSE);
  const absolute = join(dir, fileName);
  if (!existsSync(absolute)) {
    ensureDir(dir);
    writeFileSync(absolute, payload);
  } else {
    // 命中同内容文件时刷新访问时间，避免正在使用的附件被 TTL 清理
    try {
      utimesSync(absolute, new Date(), new Date());
    } catch {
      // 刷新失败不影响上传
    }
  }
  pruneChatUploads(dir);

  return {
    url: uploadUrl(`${CHAT_UPLOAD_PURPOSE}/${fileName}`),
    name: original,
    mime,
    size: payload.length,
  };
}

/** 清理超过 7 天未访问的对话临时附件 */
function pruneChatUploads(dir: string): void {
  try {
    const now = Date.now();
    for (const name of readdirSync(dir)) {
      const file = join(dir, name);
      try {
        if (now - statSync(file).mtimeMs > CHAT_UPLOAD_TTL_MS) unlinkSync(file);
      } catch {
        // 单个文件清理失败不影响上传
      }
    }
  } catch {
    // 目录不存在或读取失败时忽略
  }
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

/* ==================== 分片上传 ==================== */

const CHUNK_TMP_DIR = 'uploads-tmp';
const CHUNK_PART = '.part';
const MAX_CHUNKS = 100000;

/** uploadId 只允许小写字母数字与短横线，防止路径穿越 */
const UPLOAD_ID_RE = /^[a-z0-9-]{1,128}$/;

export function chunkDirFor(uploadId: string): string | null {
  if (!UPLOAD_ID_RE.test(uploadId)) return null;
  return join(useDataDir(), CHUNK_TMP_DIR, uploadId);
}

/** 保存单个分片；已存在则覆盖（重传同一分片） */
export function saveChunk(uploadId: string, index: number, data: Buffer): void {
  const dir = chunkDirFor(uploadId);
  if (!dir) throw createError({ statusCode: 400, statusMessage: 'uploadId 无效' });
  if (!Number.isInteger(index) || index < 0 || index >= MAX_CHUNKS) {
    throw createError({ statusCode: 400, statusMessage: '分片序号无效' });
  }
  ensureDir(dir);
  writeFileSync(join(dir, partName(index)), data);
}

/** 已收到的分片序号（断点续传查询） */
export function listChunks(uploadId: string): number[] {
  const dir = chunkDirFor(uploadId);
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(CHUNK_PART))
    .map((name) => Number(name.slice(0, -CHUNK_PART.length)))
    .filter((index) => Number.isInteger(index))
    .sort((a, b) => a - b);
}

/**
 * 合并分片并按内容寻址入库。
 * 分片按序号流式拼接后落最终路径（避免整文件驻留内存），同步算 sha1；
 * 已存在同内容文件时删掉临时文件走秒传。
 */
export async function mergeChunks(
  uploadId: string,
  total: number,
  context: { name?: string; type?: string; purpose?: UploadPurpose },
): Promise<StoredFile> {
  const dir = chunkDirFor(uploadId);
  if (!dir) throw createError({ statusCode: 400, statusMessage: 'uploadId 无效' });
  if (!Number.isInteger(total) || total < 1 || total > MAX_CHUNKS) {
    throw createError({ statusCode: 400, statusMessage: '分片总数无效' });
  }
  if (listChunks(uploadId).length < total) {
    throw createError({ statusCode: 400, statusMessage: '分片不完整' });
  }

  const original = safeBasename(context.name);
  const extension = extensionOf(original) || 'bin';
  const purpose = context.purpose ?? DEFAULT_PURPOSE;

  // 分片流式拼到临时整文件，同步计算 sha1 与大小
  const mergedTmp = join(dir, `merged${CHUNK_PART}`);
  const hash = createHash('sha1');
  let size = 0;
  for (let index = 0; index < total; index++) {
    const part = join(dir, partName(index));
    if (!existsSync(part)) throw createError({ statusCode: 400, statusMessage: `分片 ${index} 缺失` });
    const chunk = readFileSync(part);
    hash.update(chunk);
    size += chunk.length;
    if (index === 0) writeFileSync(mergedTmp, chunk);
    else appendChunk(mergedTmp, chunk);
  }

  let digest = hash.digest('hex');
  let storedExtension = extension;
  const resize = PURPOSE_RESIZE[purpose];
  const forceWebP = Boolean(resize);
  const convertible = forceWebP ? COVER_CONVERTIBLE : CONVERTIBLE;
  if (convertible.has(extension)) {
    const converted = await toWebP(readFileSync(mergedTmp), forceWebP, resize);
    if (converted) {
      writeFileSync(mergedTmp, converted.buffer);
      digest = createHash('sha1').update(converted.buffer).digest('hex');
      size = converted.buffer.length;
      storedExtension = 'webp';
    }
  }
  const finalName = `${digest}.${storedExtension}`;
  const finalDir = join(useUploadDir(), purpose);
  const absolute = join(finalDir, finalName);
  const relative = `${purpose}/${finalName}`;
  const url = uploadUrl(relative);

  const db = useDb();
  const selectSql =
    'SELECT id, name, original_name AS originalName, path, hash, url, mime, size, created_at AS createdAt FROM files WHERE path = ?';

  // 全局按内容哈希秒传：同内容跨用途复用已有记录，不再写第二份文件/记录
  const existing = findUploadByHash(digest);
  if (existing) {
    const existingAbsolute = resolveUploadPath(existing.path);
    if (existingAbsolute) {
      if (!existsSync(existingAbsolute)) {
        ensureDir(dirname(existingAbsolute));
        renameOrCopy(mergedTmp, existingAbsolute);
      }
      if (original && !existing.originalName) {
        db.prepare('UPDATE files SET original_name = ?, name = ? WHERE id = ?').run(original, original, existing.id);
        existing.originalName = original;
        existing.name = original;
      }
      cleanupChunks(uploadId);
      return { ...existing, duplicated: true };
    }
  }

  // 兜底：同路径已有记录（老数据哈希可能缺失）
  const reused = existsSync(absolute) ? (db.prepare(selectSql).get(relative) as StoredFile | undefined) : undefined;
  if (reused) {
    if (original && !reused.originalName) {
      db.prepare('UPDATE files SET original_name = ?, name = ? WHERE id = ?').run(original, original, reused.id);
      reused.originalName = original;
      reused.name = original;
    }
    cleanupChunks(uploadId);
    return { ...reused, duplicated: true };
  }

  ensureDir(finalDir);
  renameOrCopy(mergedTmp, absolute);
  cleanupChunks(uploadId);

  const mime = storedExtension === 'webp' ? 'image/webp' : context.type || mimeOf(`x.${storedExtension}`);
  const storedName = original || finalName;
  const result = db
    .prepare('INSERT INTO files (name, original_name, path, hash, url, mime, size) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(storedName, original, relative, digest, url, mime, size);

  return {
    id: Number(result.lastInsertRowid),
    name: storedName,
    originalName: original,
    path: relative,
    hash: digest,
    url,
    mime,
    size,
    createdAt: new Date().toISOString(),
    duplicated: false,
  };
}

/** 清理分片临时目录（合并成功后调用） */
export function cleanupChunks(uploadId: string): void {
  const dir = chunkDirFor(uploadId);
  if (!dir || !existsSync(dir)) return;
  try {
    for (const name of readdirSync(dir)) unlinkSync(join(dir, name));
    rmdirIfEmpty(dir);
  } catch {
    // 清理失败不影响主流程，临时文件最终由维护任务回收
  }
}

/** 上传文件列表（文件管理用）：按时间倒序分页 */
export function listUploadFiles(limit = 50, offset = 0): { files: StoredFile[]; total: number } {
  const db = useDb();
  const total = (db.prepare('SELECT COUNT(*) AS c FROM files').get() as { c: number }).c;
  const files = db
    .prepare(
      `SELECT id, name, original_name AS originalName, path, hash, url, mime, size, created_at AS createdAt
       FROM files ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, offset) as unknown as StoredFile[];
  return { files, total };
}

/* ==================== 内部小工具 ==================== */

function partName(index: number): string {
  return `${String(index).padStart(8, '0')}${CHUNK_PART}`;
}

function ensureDir(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function rmdirIfEmpty(dir: string): void {
  try {
    if (existsSync(dir) && readdirSync(dir).length === 0) rmdirSync(dir);
  } catch {
    // 非空或占用中时忽略
  }
}

function appendChunk(file: string, data: Buffer): void {
  const stream: WriteStream = createWriteStream(file, { flags: 'a' });
  stream.end(data);
}

/** 合并临时文件移动到最终路径（跨设备时退回复制） */
function renameOrCopy(from: string, to: string): void {
  try {
    renameSync(from, to);
  } catch {
    writeFileSync(to, readFileSync(from));
    try {
      unlinkSync(from);
    } catch {
      // 忽略
    }
  }
}
