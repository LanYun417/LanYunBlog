/**
 * 前端统一请求层（参照 zyf/saf-web 的 api/request.ts）。
 *
 * 职责：
 * - 收敛 HTTP 方法与 /api 前缀，业务代码只写资源路径
 * - 自动解包后端的 { code, message, data } 信封（见 app/utils/api.ts）
 * - get/post/put/del 用于交互型请求（事件回调里 await）
 * - useGet 用于 SSR 数据获取：基于 useAsyncData，必须 await 才有数据，
 *   结果随 payload 注水（同 key 多次调用只发一次请求）
 */
import { apiFetch } from '~/utils/api';

const BASE = '/api';

export interface RequestOptions {
  query?: Record<string, unknown>;
  body?: unknown;
  /** 透传给 ofetch 的其他选项 */
  [key: string]: unknown;
}

/** 路径补全 /api 前缀（调用方写完整 /api/xxx 时不重复拼） */
const url = (path: string): string => (path.startsWith('/api/') ? path : `${BASE}${path}`);

/** GET：交互型请求 */
export function get<T = unknown>(path: string, query?: Record<string, unknown>): Promise<T> {
  return apiFetch<T>(url(path), { method: 'GET', query });
}

/** POST */
export function post<T = unknown>(path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
  return apiFetch<T>(url(path), { method: 'POST', body, query });
}

/** PUT */
export function put<T = unknown>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(url(path), { method: 'PUT', body });
}

/** DELETE */
export function del<T = unknown>(path: string, query?: Record<string, unknown>): Promise<T> {
  return apiFetch<T>(url(path), { method: 'DELETE', query });
}

/**
 * SSR 数据获取：返回 useAsyncData 风格对象，data 已解包。
 *
 * 注意必须 await：useAsyncData 返回 Promise-like，await 后 SSR 阶段才有数据；
 * 直接拿对象（不 await）会让 SSR 渲染时 data 为 null。
 */
export function useGet<T = unknown>(path: string | (() => string), options: Record<string, unknown> = {}) {
  const { query, key, ...rest } = options;
  const request = typeof path === 'function' ? path : () => path;
  const handler = () => apiFetch<T>(url(request()), { query: toValue(query) as Record<string, unknown> });
  // key 必须是字符串：不传时交给 Nuxt 自动生成（否则 useAsyncData 抛 E3008）
  return key ? useAsyncData<T>(key as string, handler, rest as never) : useAsyncData<T>(handler, rest as never);
}
