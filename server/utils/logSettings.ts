import { readSetting, writeSetting } from './db';

/** 日志保留设置（存放在 settings 表 key='logs'） */
export interface LogSettings {
  /** 每张日志表（HTTP 请求 / 登录 / 操作）各自最多保留的条数 */
  maxRows: number;
}

export const LOG_SETTINGS_KEY = 'logs';
/** 每张日志表默认最多保留的条数 */
export const LOG_MAX_ROWS_DEFAULT = 10_000;
export const LOG_MAX_ROWS_MIN = 100;
export const LOG_MAX_ROWS_MAX = 1_000_000;

/** 把任意输入收敛到合法区间（读取旧配置 / 默认值兜底时用） */
export function clampLogMaxRows(value: unknown): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) return LOG_MAX_ROWS_DEFAULT;
  return Math.min(LOG_MAX_ROWS_MAX, Math.max(LOG_MAX_ROWS_MIN, num));
}

export function getLogSettings(): LogSettings {
  const saved = readSetting<Partial<LogSettings>>(LOG_SETTINGS_KEY, {});
  return { maxRows: clampLogMaxRows(saved?.maxRows ?? LOG_MAX_ROWS_DEFAULT) };
}

export function saveLogSettings(input: Partial<LogSettings>): LogSettings {
  const next: LogSettings = { maxRows: clampLogMaxRows(input.maxRows) };
  writeSetting(LOG_SETTINGS_KEY, next);
  return next;
}
