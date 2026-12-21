/** 日志：请求 / 登录 / 操作 / 统计 / 清理 / 设置 */
import { get, post, put, useGet } from './request';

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

export interface LogSettings {
  /** 每张日志表各自最多保留的条数 */
  maxRows: number;
  defaultMaxRows: number;
  limits: { min: number; max: number };
  /** 备份保留天数 */
  backupKeepDays: number;
}

export function getLogSettingsApi(): Promise<LogSettings> {
  return get<LogSettings>('/admin/log-center/settings');
}

export function updateLogSettingsApi(maxRows: number): Promise<{ maxRows: number; trimmed: Record<string, number> }> {
  return put('/admin/log-center/settings', { maxRows });
}
