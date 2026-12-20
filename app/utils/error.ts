/**
 * 从请求异常里取用户可读提示。
 *
 * 后端统一错误响应为 { code, message, data: null }（见 server/error.ts），
 * ofetch 抛出的 FetchError 会把它挂在只读的 error.data 上——优先取它，
 * 再兜底 statusMessage 与普通 Error.message；FetchError 自带的
 * 「[PUT] /api/xxx: 400 ...」属于技术文案，不直接展示给用户。
 */
export function errorMessage(error: unknown, fallback = '操作失败，请重试'): string {
  if (typeof error === 'string' && error) return error;
  if (typeof error === 'object' && error !== null) {
    const record = error as {
      data?: { message?: unknown; statusMessage?: unknown } | null;
      statusMessage?: unknown;
      message?: unknown;
      response?: unknown;
    };
    const fromData = record.data?.message ?? record.data?.statusMessage;
    if (typeof fromData === 'string' && fromData) return fromData;
    // FetchError 的 statusMessage 是 HTTP statusText（如 Bad Request），不是业务提示
    if (!('response' in record) && typeof record.statusMessage === 'string' && record.statusMessage) {
      return record.statusMessage;
    }
    // FetchError.message 形如「[METHOD] url: status ...」，对用户无意义
    if (typeof record.message === 'string' && record.message && !/^\[[A-Z]+\]\s/.test(record.message)) {
      return record.message;
    }
  }
  return fallback;
}
