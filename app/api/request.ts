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
 *
 * key 必须按「接口路径 + query」唯一生成：useAsyncData 不传 key 时，
 * 编译器按调用点生成自动 key，而所有 useGet 都落在本文件同一行——
 * 会让所有接口共用同一个缓存 key，先请求的接口把后请求的接口数据顶掉
 * （典型症状：分类/标签串数据、编辑页报「文章不存在」）。
 * query 里的值可能是 ref（调用方传响应式对象），发请求/生成 key 前统一解包，
 * 避免把 Vue 内部结构（dep/__v_isRef）序列化进 URL 和 key。
 */
export function useGet<T = unknown>(path: string | (() => string), options: Record<string, unknown> = {}) {
  const { query, key, ...rest } = options;
  const request = typeof path === 'function' ? path : () => path;

  const resolvedQuery = (): Record<string, unknown> | undefined => {
    const raw = toValue(query);
    if (!raw) return undefined;
    return JSON.parse(JSON.stringify(raw, (_k, v) => (isRef(v) ? v.value : v))) as Record<string, unknown>;
  };

  const handler = () => apiFetch<T>(url(request()), { query: resolvedQuery() });

  // 统一用 getter 作 key：静态 query 时 key 恒定（行为同字符串 key），
  // 含 ref 的响应式 query 变化时会自动重新请求。
  const buildKey = (): string => {
    const plain = resolvedQuery();
    return plain ? `api:${url(request())}:${JSON.stringify(plain)}` : `api:${url(request())}`;
  };
  const resolvedKey = key ? (key as string) : () => buildKey();

  return useAsyncData<T>(resolvedKey as never, handler, rest as never);
}
