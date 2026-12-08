/**
 * 图形验证码：公开接口，供友链申请等表单使用。
 * 带同 IP 频率限制：验证码生成需要 sharp 光栅化（CPU）+ 内存存储，
 * 不限制会被刷接口拖垮进程。
 */
import type { H3Event } from 'h3';

const WINDOW_MS = 60 * 1000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

function assertNotFlooding(event: H3Event): void {
  const ip = getClientIp(event);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= LIMIT) {
    throw createError({ statusCode: 429, statusMessage: '请求过于频繁，请稍后再试' });
  }
  recent.push(now);
  hits.set(ip, recent);
  // 顺手清理过期 IP，避免 Map 长期累积
  if (hits.size > 2000) {
    for (const [key, times] of hits) {
      if (!times.some((time) => now - time < WINDOW_MS)) hits.delete(key);
    }
  }
}

export default defineEventHandler(async (event) => {
  assertNotFlooding(event);
  return createCaptcha();
});