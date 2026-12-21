/** 日志：请求 / 登录 / 操作 / 统计 / 清理 */
import { post, useGet } from './request';

export interface LogQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  [key: string]: unknown;
}

export function useRequestLogsApi(query: LogQuery) {
  return useGet<{ items: unknown[]; total: number }>('/admin/log-center/request', { query });
}

export function useLoginLogsApi(query: LogQuery) {
  return useGet<{ items: unknown[]; total: number }>('/admin/log-center/login', { query });
}

export function useOperationLogsApi(query: LogQuery) {
  return useGet<{ items: unknown[]; total: number }>('/admin/log-center/operation', { query });
}

export function useLogStatsApi<T = unknown>(options: Record<string, unknown> = {}) {
  return useGet<T>('/admin/log-center/stats', options);
}

export function clearLogsApi(days: number, type?: string): Promise<{ ok: boolean; removed: number; keptDays: number }> {
  return post('/admin/log-center/clear', { days, type });
}
