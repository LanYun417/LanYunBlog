import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { H3Event } from 'h3';

const COOKIE_NAME = 'lyblog_admin';
const MAX_AGE = 60 * 60 * 24 * 7;

function sessionSecret(): string {
  const config = useRuntimeConfig();
  return config.sessionSecret || 'lyblog-dev-secret-change-me';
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

export function isAdmin(event: H3Event): boolean {
  return verifyAdminToken(getCookie(event, COOKIE_NAME));
}

/** 所有写接口的第一道闸：未登录直接 401，不进入业务逻辑 */
export function requireAdmin(event: H3Event): void {
  if (!isAdmin(event)) {
    throw createError({ statusCode: 401, statusMessage: '登录已失效，请重新登录' });
  }
}

interface Attempt {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, Attempt>();
const WINDOW = 10 * 60 * 1000;
const LIMIT = 5;

function clientIp(event: H3Event): string {
  const forwarded = getHeader(event, 'x-forwarded-for');
  return (forwarded?.split(',')[0] ?? event.node.req.socket.remoteAddress ?? 'unknown').trim();
}

/** 登录失败限流：同一 IP 十分钟内五次失败即锁定，防止弱口令被穷举 */
export function assertLoginAllowed(event: H3Event): void {
  const ip = clientIp(event);
  const record = attempts.get(ip);
  if (record && record.resetAt > Date.now() && record.count >= LIMIT) {
    throw createError({ statusCode: 429, statusMessage: '尝试次数过多，请十分钟后再试' });
  }
}

export function recordLoginFailure(event: H3Event): void {
  const ip = clientIp(event);
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW });
    return;
  }
  record.count += 1;
}

export function clearLoginFailures(event: H3Event): void {
  attempts.delete(clientIp(event));
}

/** 生成随机文件名，保留原始扩展名，杜绝路径穿越与同名覆盖 */
export function randomFileName(extension: string): string {
  return `${Date.now().toString(36)}${randomBytes(6).toString('hex')}.${extension}`;
}

export function adminPassword(): string {
  const config = useRuntimeConfig();
  return config.adminPassword || 'admin123';
}
