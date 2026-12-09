/**
 * 从请求异常里取用户可读提示。
 *
 * 后端统一错误响应为 { code, message, data: null }（见 server/error.ts），
 * ofetch 抛出的 FetchError 会把它挂在 error.data 上。
 * 兼容旧格式 statusMessage 与纯 Error/字符串，取不到时回落 fallback。
 */
export function errorMessage(error: unknown, fallback = '操作失败，请重试'): string {
  if (typeof error === 'string' && error) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const record = error as { data?: { message?: unknown; statusMessage?: unknown }; message?: unknown };
    const fromData = record.data?.message ?? record.data?.statusMessage;
    if (typeof fromData === 'string' && fromData) return fromData;
    if (typeof record.message === 'string' && record.message) return record.message;
  }
  return fallback;
}
