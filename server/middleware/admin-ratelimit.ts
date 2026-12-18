/**
 * 后台写接口统一限流：/api/admin/** 的 POST/PUT/PATCH/DELETE 按客户端 IP
 * 每分钟 120 次（放宽到不影响正常后台操作，但能挡住脚本批量刷）。
 *
 * - GET 读请求不限流（表格分页/查询是高频正常操作）
 * - 登录接口不在此限流（登录失败锁定由 auth.ts 的 5 次/10 分钟负责）
 * - 更严的业务限流（如 AI 生成 20 次/分钟）在各接口内部另行声明
 */
import { getMethod } from 'h3';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const WINDOW_MS = 60 * 1000;
const LIMIT = 120;

export default defineEventHandler((event) => {
  const path = event.path ?? '';
  if (!path.startsWith('/api/admin/')) return;
  if (!WRITE_METHODS.has(getMethod(event))) return;
  // 登录/退出不按写限流计（登录防爆破在 auth.ts；失败计数窗口独立更可靠）
  if (path === '/api/auth' || path.startsWith('/api/auth/')) return;

  assertRateLimit(event, 'admin-write', WINDOW_MS, LIMIT);
});
