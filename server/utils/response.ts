/**
 * 统一响应体工具（参照 zyf/saf-api 的 { code, message, data } 约定）。
 *
 * 用法（业务接口显式包装返回值）：
 *   return ok(articles)                  // { code: 200, message: 'success', data: articles }
 *   return ok({ files, total }, '查询成功')
 *   throw apiError(404, '文章不存在')     // HTTP 404 + { code: 404, message, data: null }
 *
 * 前端由 app/utils/api.ts 的 apiFetch/useApiFetch 自动解包，业务代码拿到的是 data 本体。
 */
import type { ApiResponse } from '#shared/types/api';

export type { ApiResponse } from '#shared/types/api';

export const SUCCESS_CODE = 200;
export const SUCCESS_MESSAGE = 'success';

/** 成功响应 */
export function ok<T>(data: T, message: string = SUCCESS_MESSAGE): ApiResponse<T> {
  return { code: SUCCESS_CODE, message, data };
}

/** 业务错误码（与 zyf 的 ERROR_CODE 对齐） */
export const ERROR_CODE = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
} as const;

/** 失败响应体 */
export function fail(message: string, code: number = ERROR_CODE.BAD_REQUEST): ApiResponse<null> {
  return { code, message, data: null };
}

/**
 * 抛出统一格式的业务错误。
 * HTTP 状态码与业务码一致（401/403/404 等语义保留），
 * 响应体通过 createError 的 data 字段承载，前端解包层会识别。
 */
export function apiError(message: string, code: number = ERROR_CODE.BAD_REQUEST): never {
  throw createError({ statusCode: code, statusMessage: message, data: fail(message, code) });
}

/** 从 h3 错误对象里取业务码 */
export function errorCodeOf(error: unknown): number {
  if (typeof error !== 'object' || error === null) return ERROR_CODE.INTERNAL;
  const record = error as { statusCode?: unknown; code?: unknown };
  const status = Number(record.statusCode ?? record.code);
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : ERROR_CODE.INTERNAL;
}

/** 从 h3 错误对象里取用户可读提示 */
export function errorMessageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const record = error as { statusMessage?: unknown; message?: unknown };
    if (typeof record.statusMessage === 'string' && record.statusMessage) return record.statusMessage;
    if (typeof record.message === 'string' && record.message) return record.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return '服务器内部错误';
}
