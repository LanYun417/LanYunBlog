/**
 * 日志维护：每日备份昨日日志（JSONL + gzip）+ 清理 7 天前数据。
 * 由 Nitro 定时任务（server/tasks/log-maintenance.ts）在每天 00:00 触发。
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const TABLES = ['request_logs', 'login_logs', 'operation_logs'] as const;
type LogTable = (typeof TABLES)[number];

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

/** 备份单张表的昨日日志为 gzip 压缩的 JSONL；无数据或文件已存在时跳过 */
function backupTable(table: LogTable, date: string, start: string, end: string): string | null {
  const rows = useDb()
    .prepare(`SELECT * FROM ${table} WHERE created_at >= ? AND created_at <= ?`)
    .all(start, end) as Record<string, unknown>[];
  if (!rows.length) return null;

  const file = join(BACKUP_DIR, `${table}-${date}.jsonl.gz`);
  if (existsSync(file)) return file; // 已有备份则不重复写

  const jsonl = rows.map((row) => JSON.stringify(row)).join('\n');
  writeFileSync(file, gzipSync(Buffer.from(jsonl, 'utf-8')));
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
