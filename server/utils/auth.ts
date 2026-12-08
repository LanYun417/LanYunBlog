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

/** 登录限流按真实客户端 IP 计（getClientIp 默认不信可伪造的代理头） */
function clientIp(event: H3Event): string {
  return getClientIp(event);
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

/** 默认密码只警告一次，避免每次登录刷屏 */
let warnedDefaultPassword = false;

export function adminPassword(): string {
  const config = useRuntimeConfig();
  if (config.adminPassword) return config.adminPassword;
  if (!warnedDefaultPassword) {
    warnedDefaultPassword = true;
    console.warn('[auth] 未配置 NUXT_ADMIN_PASSWORD，正在使用默认密码 admin123 —— 公网部署前务必在 .env 中修改');
  }
  return 'admin123';
}
