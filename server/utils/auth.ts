import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { H3Event } from 'h3';

const COOKIE_NAME = 'lyblog_admin';
const MAX_AGE = 60 * 60 * 24 * 7;

/** 未配置密钥时的进程内兜底（保证同一进程内 token 校验一致） */
let fallbackSecret: string | null = null;

/**
 * 会话签名密钥。
 * 优先 NUXT_SESSION_SECRET；未配置时生成随机密钥并持久化到 data/.session-secret
 * （600 权限），绝不使用可预测的硬编码默认值——否则任何人都能伪造管理员 token。
 */
function sessionSecret(): string {
  const config = useRuntimeConfig();
  if (config.sessionSecret) return config.sessionSecret;

  const file = join(useDataDir(), '.session-secret');
  try {
    if (existsSync(file)) {
      const saved = readFileSync(file, 'utf-8').trim();
      if (saved) return saved;
    }
    const secret = randomBytes(32).toString('hex');
    writeFileSync(file, secret, { mode: 0o600 });
    console.warn('[auth] 未配置 NUXT_SESSION_SECRET，已生成随机密钥并持久化到 data/.session-secret');
    return secret;
  } catch (error) {
    // 极端情况（目录只读）：退化为进程内随机密钥，重启后旧 token 失效但不牺牲安全性
    console.error('[auth] 无法持久化会话密钥，使用进程内随机密钥：', error);
    fallbackSecret ??= randomBytes(32).toString('hex');
    return fallbackSecret;
  }
}

function sign(payload: string): string {
  return createHmac('sha256', sessionSecret()).update(payload).digest('hex');
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** 定长比较，避免通过响应时间猜测密码 */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function createAdminToken(): string {
  const exp = Date.now() + MAX_AGE * 1000;
  return `${exp}.${sign(`admin:${exp}`)}`;
}

export function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const [rawExp, signature] = token.split('.');
  const exp = Number(rawExp);
  if (!exp || !signature || exp < Date.now()) return false;
  return safeEqual(signature, sign(`admin:${exp}`));
}

export function setAdminCookie(event: H3Event, token: string): void {
  setCookie(event, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: !import.meta.dev,
    maxAge: MAX_AGE,
  });
}

export function clearAdminCookie(event: H3Event): void {
  deleteCookie(event, COOKIE_NAME, { path: '/' });
}

/** 未设置访问密码时，后台完全开放，无需 Cookie */
export function isPasswordRequired(): boolean {
  return Boolean(adminPassword());
}

export function isAdmin(event: H3Event): boolean {
  if (!isPasswordRequired()) return true;
  return verifyAdminToken(getCookie(event, COOKIE_NAME));
}

/** 所有写接口的第一道闸：未登录直接 401，不进入业务逻辑 */
export function requireAdmin(event: H3Event): void {
  if (!isAdmin(event)) {
    throw apiError('登录已失效，请重新登录', 401);
  }
}

interface Attempt {
  count: number;
  resetAt: number;
  lockedUntil: number;
}

const attempts = new Map<string, Attempt>();
/** 失败计数窗口：1 小时内累计，保证封禁可以逐次叠加 */
const WINDOW = 60 * 60 * 1000;
/** 触发封禁的失败次数 */
const LIMIT = 5;
/** 每次达到上限后再失败，封禁延长 10 分钟 */
const LOCK_STEP = 10 * 60 * 1000;
/** 封禁累计上限：1 小时 */
const MAX_LOCK = 60 * 60 * 1000;

/** 登录限流按真实客户端 IP 计（getClientIp 默认不信可伪造的代理头） */
function clientIp(event: H3Event): string {
  return getClientIp(event);
}

/**
 * 登录失败限流：同一 IP 1 小时窗口内累计 5 次密码错误即封禁 10 分钟；
 * 封禁结束后继续失败会再延长 10 分钟，累计最长 1 小时。
 */
export function assertLoginAllowed(event: H3Event): void {
  const ip = clientIp(event);
  const record = attempts.get(ip);
  if (record && record.lockedUntil > Date.now()) {
    const minutes = Math.max(1, Math.ceil((record.lockedUntil - Date.now()) / 60_000));
    throw createError({ statusCode: 429, statusMessage: `尝试次数过多，请 ${minutes} 分钟后再试` });
  }
}

export function recordLoginFailure(event: H3Event): void {
  const ip = clientIp(event);
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW, lockedUntil: 0 });
    return;
  }
  record.count += 1;
  if (record.count < LIMIT) return;
  // 已达上限：每多失败一次延长 10 分钟，累计最高 1 小时
  record.lockedUntil = Math.min(now + MAX_LOCK, Math.max(record.lockedUntil, now) + LOCK_STEP);
  record.resetAt = Math.max(record.resetAt, now + WINDOW);
}

export function clearLoginFailures(event: H3Event): void {
  attempts.delete(clientIp(event));
}

/** 生成随机文件名，保留原始扩展名，杜绝路径穿越与同名覆盖 */
export function randomFileName(extension: string): string {
  return `${Date.now().toString(36)}${randomBytes(6).toString('hex')}.${extension}`;
}

/** 访问密码：未配置（空字符串）时返回空，表示后台不需要密码 */
export function adminPassword(): string {
  const config = useRuntimeConfig();
  return typeof config.adminPassword === 'string' ? config.adminPassword.trim() : '';
}
