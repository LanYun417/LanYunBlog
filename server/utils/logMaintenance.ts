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
/** 保留天数：只留最近 7 天 */
const KEEP_DAYS = 7;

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

/** 清理 N 天前的日志（本地时区边界，与被清理数据本应已在各自「昨日」备份过） */
export function purgeOldLogs(keepDays = KEEP_DAYS): Record<LogTable, number> {
  const db = useDb();
  const removed = {} as Record<LogTable, number>;
  for (const table of TABLES) {
    const result = db
      .prepare(`DELETE FROM ${table} WHERE created_at < datetime('now', 'localtime', ?)`)
      .run(`-${keepDays} day`);
    removed[table] = Number(result.changes ?? 0);
  }
  return removed;
}

/** 每日维护入口：先备份昨日，再清理过期数据 */
export function runLogMaintenance(): {
  backup: { date: string; files: string[] };
  purged: Record<LogTable, number>;
} {
  return { backup: backupYesterdayLogs(), purged: purgeOldLogs() };
}
