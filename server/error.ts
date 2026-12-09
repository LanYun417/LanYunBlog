/**
 * 全局错误响应（参照 zyf/saf-api 的 AllExceptionsFilter）。
 *
 * Nitro 自定义错误处理器：所有未被 handler 捕获的异常最终都到这里，
 * 统一输出 { code, message, data: null }，HTTP 状态码保留传输层语义。
 *
 * 成功响应由各接口 return ok(...) 产出（见 server/utils/response.ts）。
 */
import { send, setResponseHeader, setResponseStatus } from 'h3';

export default defineNitroErrorHandler((error, event) => {
  const statusCode = Number((error as { statusCode?: number }).statusCode) || 500;
  const statusMessage = String((error as { statusMessage?: string }).statusMessage ?? '');
  const code = errorCodeOf(error);
  const message = errorMessageOf(error);

  // 非 API 错误：保持简洁 JSON，不影响页面与静态资源
  if (!event.path.startsWith('/api/')) {
    setResponseStatus(event, statusCode, statusMessage);
    setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8');
    return send(event, JSON.stringify({ error: true, statusCode, message }));
  }

  // API 错误：统一格式（code 与 HTTP 状态码对齐）
  setResponseStatus(event, code, statusMessage);
  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8');
  setResponseHeader(event, 'Cache-Control', 'no-cache');
  return send(event, JSON.stringify({ code, message: message || statusMessage, data: null }));
});
