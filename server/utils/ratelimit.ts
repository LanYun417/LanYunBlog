/**
 * 通用滑动窗口限流（内存 Map）。
 *
 * 复用 server/api/public/captcha.get.ts 的模式，抽成命名空间化的 helper：
 * - 按客户端 IP（getClientIp 默认不信可伪造的代理头）+ 命名空间计窗口
 * - 过期条目自动清理，防止 Map 无限增长
 * - 进程内有效：单进程部署足够；多实例部署需换共享存储（当前项目单进程）
 */

import type { H3Event } from 'h3';
import { getClientIp } from './log';
import { apiError } from './response';

interface Hit {
  times: number[];
}

const buckets = new Map<string, Hit>();

/** 过期数据整体清理的触发阈值（避免每次请求都全量扫描） */
const CLEANUP_AT = 5000;

function cleanup(now: number, windowMs: number): void {
  if (buckets.size < CLEANUP_AT) return;
  for (const [key, hit] of buckets) {
    if (!hit.times.some((time) => now - time < windowMs)) buckets.delete(key);
  }
}

/**
 * 检查并记录一次请求：超限抛出 429。
 *
 * @param namespace 命名空间（如 'ai-generate' / 'upload' / 'admin-write'），
 *                  不同空间互不计数
 * @param windowMs  窗口长度（毫秒）
 * @param limit     窗口内最大次数
 */
export function assertRateLimit(event: H3Event, namespace: string, windowMs: number, limit: number): void {
  const ip = getClientIp(event);
  const key = `${namespace}:${ip}`;
  const now = Date.now();

  const hit = buckets.get(key);
  if (!hit) {
    buckets.set(key, { times: [now] });
    return;
  }

  hit.times = hit.times.filter((time) => now - time < windowMs);
  if (hit.times.length >= limit) {
    throw apiError('操作过于频繁，请稍后再试', 429);
  }
  hit.times.push(now);
  buckets.set(key, hit);
  cleanup(now, windowMs);
}

/** 清空某命名空间下的某 IP 计数（如登录成功后重置失败计数，行为对齐 auth.ts） */
export function resetRateLimit(event: H3Event, namespace: string): void {
  buckets.delete(`${namespace}:${getClientIp(event)}`);
}
