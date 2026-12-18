/**
 * 日志维护：每日备份昨日日志（JSONL + gzip）+ 清理 7 天前数据。
 * 由 Nitro 定时任务（server/tasks/log-maintenance.ts）在每天 00:00 触发。
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const TABLES = ['request_logs', 'login_logs', 'operation_logs'] as const;
type LogTable = (typeof TABLES)[number];

/** 字段转字符串，null/空值归一为 '-'，清洗空白字符并按 max 截断 */
function field(value: unknown, max = 200): string {
  if (value === null || value === undefined) return '-';
  const text = String(value)
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return (text || '-').slice(0, max);
}

/**
 * 一行一条的纯文本日志（给人看的 .log）：
 * - request_logs：   时间  方法  路径  状态  耗时  大小  [IP 归属地 ISP]  UA
 * - login_logs：     时间  成功/失败  [IP 归属地 ISP]  原因  UA
 * - operation_logs： 时间  动作  目标  状态  [IP 归属地 ISP]  API  详情  UA
 */
function formatRow(table: LogTable, row: Record<string, unknown>): string {
  const time = field(row.created_at);
  const ua = field(row.ua, 160);
  const geo = `[${field(row.ip)} ${field(row.location)}${row.isp ? ` ${field(row.isp)}` : ''}]`;

  if (table === 'request_logs') {
    const size = Number(row.size) || 0;
    const sizeText = size >= 1024 ? `${(size / 1024).toFixed(1)}KB` : `${size}B`;
    return `${time}  ${field(row.method)} ${field(row.path, 300)}  ${field(row.status)}  ${field(row.duration)}ms  ${sizeText}  ${geo}  ${ua}`;
  }
  if (table === 'login_logs') {
    return `${time}  ${row.success ? '成功' : '失败'}  ${geo}  ${field(row.reason, 200)}  ${ua}`;
  }
  return `${time}  ${field(row.action)} ${field(row.target, 120)}  ${field(row.status)}  ${geo}  ${field(row.path, 120)}  ${field(row.detail, 500)}  ${ua}`;
}

/** 备份目录（cwd 相对；服务以项目根为 cwd 启动；.gitignore 已忽略 /data） */
const BACKUP_DIR = 'data/log-backup';
/** 保留天数：登录/操作日志只留最近 7 天（按天） */
const KEEP_DAYS = 7;
/**
 * 访问日志按条数封顶：量最大且可被扫描刷爆，按条数封顶比按天更稳。
 * 默认 1 万条，运行时由 runtimeConfig.logMaxRequestRows 覆盖。
 */
const MAX_REQUEST_ROWS = 10_000;

/** 本地时区的昨日 [开始, 结束) 边界，与表内 created_at（localtime 存储）对齐 */
function yesterdayRange(): { start: string; end: string; date: string } {
  const db = useDb();
  const date = String(db.prepare(`SELECT date('now', 'localtime', '-1 day') AS d`).get()?.d ?? '');
  return {
    date,
    start: `${date} 00:00:00`,
    end: `${date} 23:59:59`,
  };
}

/** 备份单张表的昨日日志为 gzip 压缩的纯文本 .log；无数据或文件已存在时跳过 */
function backupTable(table: LogTable, date: string, start: string, end: string): string | null {
  const rows = useDb()
    .prepare(`SELECT * FROM ${table} WHERE created_at >= ? AND created_at <= ?`)
    .all(start, end) as Record<string, unknown>[];
  if (!rows.length) return null;

  const file = join(BACKUP_DIR, `${table}-${date}.log.gz`);
  if (existsSync(file)) return file; // 已有备份则不重复写

  writeFileSync(file, gzipSync(Buffer.from(rows.map((row) => formatRow(table, row)).join('\n') + '\n', 'utf-8')));
  return file;
}

/** 备份昨日全部日志 */
export function backupYesterdayLogs(): { date: string; files: string[] } {
  const { date, start, end } = yesterdayRange();
  if (!date) return { date: '', files: [] };

  mkdirSync(BACKUP_DIR, { recursive: true });
  const files: string[] = [];
  for (const table of TABLES) {
    const file = backupTable(table, date, start, end);
    if (file) files.push(file);
  }
  return { date, files };
}

/**
 * 清理过期日志（本地时区边界，与被清理数据本应已在各自「昨日」备份过）：
 * - request_logs 按条数封顶（保留最新 maxRows 条，按 id 降序）；
 * - login_logs / operation_logs 按天数保留（keepDays）。
 * 访问日志量最大、可被扫描器刷爆，按条数才真正可控。
 */
export function purgeOldLogs(keepDays = KEEP_DAYS, maxRows = MAX_REQUEST_ROWS): Record<LogTable, number> {
  const db = useDb();
  const removed = {} as Record<LogTable, number>;

  const rows = Math.min(Math.max(Math.round(maxRows) || MAX_REQUEST_ROWS, 100), 1_000_000);
  const requestResult = db
    .prepare(`DELETE FROM request_logs WHERE id NOT IN (SELECT id FROM request_logs ORDER BY id DESC LIMIT ?)`)
    .run(rows);
  removed.request_logs = Number(requestResult.changes ?? 0);

  for (const table of ['login_logs', 'operation_logs'] as const) {
    const result = db
      .prepare(`DELETE FROM ${table} WHERE created_at < datetime('now', 'localtime', ?)`)
      .run(`-${keepDays} day`);
    removed[table] = Number(result.changes ?? 0);
  }
  return removed;
}

/** 每日维护入口：先备份昨日，再按策略清理 */
export function runLogMaintenance(options?: { keepDays?: number; maxRequestRows?: number }): {
  backup: { date: string; files: string[] };
  purged: Record<LogTable, number>;
} {
  const { backup } = backupYesterdayLogs();
  const purged = purgeOldLogs(options?.keepDays, options?.maxRequestRows);
  return { backup, purged };
}
