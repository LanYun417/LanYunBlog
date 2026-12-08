/**
 * 图形验证码（移植自 zyf / saf-api 的 captcha.service.ts）。
 *
 * 设计要点：
 * - 用 sharp 把 SVG 光栅化为 PNG，验证码明文不会残留在响应里被直接读取；
 * - 答案存进程内 Map（单次有效 + TTL），校验时「取出即删除」；
 * - 失败降级：存储不可用时验证码不可用（不误放行）。
 */
import { randomInt, randomUUID } from 'node:crypto';
import sharp from 'sharp';

/** 字符集：剔除易混淆的 0/O/1/I */
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const WIDTH = 120;
const HEIGHT = 40;
const TTL_MS = 5 * 60 * 1000;
const LENGTH = 4;

const NOISE_COLORS = ['#94a3b8', '#a5b4fc', '#f9a8d4', '#7dd3fc', '#fca5a5', '#86efac'];
const CHAR_COLORS = ['#1e293b', '#334155', '#1d4ed8', '#0f766e', '#7c2d12'];

const store = new Map<string, { code: string; expiresAt: number }>();

/** 内存上限：公开接口可被刷，超过后淘汰最旧条目，避免 Map 无限增长拖垮进程 */
const MAX_ENTRIES = 5000;

function cleanup(): void {
  const now = Date.now();
  for (const [key, value] of store) {
    if (value.expiresAt < now) store.delete(key);
  }
  // 仍未降到上限以下时，按插入顺序淘汰最旧（Map 迭代即插入顺序）
  while (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

function randomCode(): string {
  let code = '';
  for (let i = 0; i < LENGTH; i += 1) code += CHARSET[randomInt(CHARSET.length)];
  return code;
}

function buildSvg(code: string): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#f1f5fb"/>`,
  ];
  for (let i = 0; i < 5; i += 1) {
    const color = NOISE_COLORS[randomInt(NOISE_COLORS.length)];
    parts.push(
      `<line x1="${randomInt(WIDTH)}" y1="${randomInt(HEIGHT)}" x2="${randomInt(WIDTH)}" y2="${randomInt(HEIGHT)}" stroke="${color}" stroke-width="1"/>`,
    );
  }
  for (let i = 0; i < 30; i += 1) {
    const color = NOISE_COLORS[randomInt(NOISE_COLORS.length)];
    parts.push(`<circle cx="${randomInt(WIDTH)}" cy="${randomInt(HEIGHT)}" r="1" fill="${color}"/>`);
  }
  const step = (WIDTH - 16) / code.length;
  code.split('').forEach((char, index) => {
    const x = 8 + Math.round(step * index) + randomInt(4);
    const y = 29 + randomInt(5);
    const angle = randomInt(31) - 15;
    const color = CHAR_COLORS[randomInt(CHAR_COLORS.length)];
    parts.push(
      `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="bold" fill="${color}" transform="rotate(${angle} ${x} ${y})">${char}</text>`,
    );
  });
  parts.push('</svg>');
  return parts.join('');
}

export interface CaptchaResult {
  captchaId: string;
  image: string;
}

/** 生成一张验证码；答案入内存，返回 id 与 PNG data URL */
export async function createCaptcha(): Promise<CaptchaResult> {
  cleanup();
  const code = randomCode();
  const captchaId = randomUUID();
  const png = await sharp(Buffer.from(buildSvg(code)))
    .png()
    .toBuffer();
  store.set(captchaId, { code, expiresAt: Date.now() + TTL_MS });
  return { captchaId, image: `data:image/png;base64,${png.toString('base64')}` };
}

/** 校验验证码（单次有效、大小写不敏感）；失败或过期返回 false */
export function verifyCaptcha(captchaId?: string, captchaCode?: string): boolean {
  if (!captchaId || !captchaCode) return false;
  const entry = store.get(captchaId);
  if (!entry) return false;
  store.delete(captchaId); // 取出即删，无论对错都作废
  if (entry.expiresAt < Date.now()) return false;
  return entry.code.toLowerCase() === captchaCode.trim().toLowerCase();
}
