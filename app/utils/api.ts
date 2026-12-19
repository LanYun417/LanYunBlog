/**
 * 统一响应体的前端解耦层。
 *
 * 后端所有 /api/** 都返回 { code, message, data }（见 server/utils/response.ts 的 ok()），
 * 这里在调用边界自动解包成业务数据，业务代码无需感知信封结构。
 *
 * - apiFetch：替代 $fetch，Promise<T> 语义不变
 * - useApiFetch：替代 useFetch，返回的 data 是解包后的 Ref<T>，
 *   refresh/execute/pending/error/status 等原样保留
 */
import type { ApiResponse } from '#shared/types/api';

/** 判断是否为统一响应信封 */
function isEnvelope(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.code === 'number' && typeof record.message === 'string' && 'data' in record;
}

/** 解包：非信封（静态资源、第三方接口）原样返回 */
function unwrap<T>(value: unknown): T {
  return (isEnvelope(value) ? value.data : value) as T;
}

/**
 * 带统一解包的 $fetch。
 * 用法与 $fetch 完全一致：apiFetch<T>('/api/xxx', { method, body })。
 * 错误时自动把后端 { code, message, data: null } 的 message 挂到 error.data.message，
 * 业务层可直接用 errorMessage(error) 拿到友好提示。
 */
export function apiFetch<T = unknown>(request: string, options?: Record<string, unknown>): Promise<T> {
  return $fetch<unknown>(request, options as never)
    .then((response) => unwrap<T>(response))
    .catch((error: unknown) => {
      // ofetch 抛出的 FetchError 挂载了 response.data
      if (typeof error === 'object' && error !== null && 'data' in error) {
        const data = (error as { data?: unknown }).data;
        if (typeof data === 'object' && data !== null && 'message' in data) {
          const message = (data as { message?: unknown }).message;
          if (typeof message === 'string' && message) {
            // 保证 error.data.message 存在，供 errorMessage 读取
            (error as Record<string, unknown>).data = { ...(data as Record<string, unknown>), message };
          }
        }
      }
      throw error;
    });
}

/**
 * 带统一解包的 useFetch。
 * 泛型参数写业务数据类型（与原来 useFetch<T> 一致），内部自动处理信封。
 */
export function useApiFetch<T = unknown>(request: Parameters<typeof useFetch>[0], options?: Record<string, unknown>) {
  const result = useFetch<unknown>(request, options as never);
  const data = computed(() => unwrap<T>(result.data.value));
  // useFetch 返回普通对象（属性是 ref），展开安全；data 覆盖为解包后的 computed
  return { ...result, data } as Omit<typeof result, 'data'> & { data: ComputedRef<T | null> };
}
