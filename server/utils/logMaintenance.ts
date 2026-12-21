/**
 * 日志维护：
 * 1. 在线日志按条数封顶：request_logs / login_logs / operation_logs 三张表各自保留最新 N 条
 *    （默认 10000，可在后台「日志管理 → 日志设置」调整），防止被刷爆；
 * 2. 每日 00:00 备份昨日日志：生成 `<日期>-logs/` 目录（内含 runtime.log / request.log /
 *    operation.log / login.log 四个纯文本文件），整目录压缩为 `<日期>-logs.tar.gz`；
 * 3. 备份只保留最近 7 天；
 * 4. 在线运行日志文件（data/logs/runtime-*.log）同样只保留最近 7 天。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { useDataDir } from './db';
import { clampLogMaxRows, getLogSettings } from './logSettings';
import { runtimeLogFile, runtimeLogsDir } from './runtimeLog';

const TABLES = ['request_logs', 'login_logs', 'operation_logs'] as const;
type LogTable = (typeof TABLES)[number];

/** 备份 / 运行日志保留天数 */
export const BACKUP_KEEP_DAYS = 7;

const BACKUP_NAME_RE = /^\d{4}-\d{2}-\d{2}-logs\.tar\.gz$/;
const RUNTIME_NAME_RE = /^runtime-(\d{4}-\d{2}-\d{2})\.log$/;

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

/** 备份目录（跟随数据目录：默认 data/log-backup） */
function backupDir(): string {
  return join(useDataDir(), 'log-backup');
}

/** 本地时区的昨日日期串（与表内 created_at 的 localtime 对齐） */
function yesterdayDate(): string {
  const row = useDb().prepare(`SELECT date('now', 'localtime', '-1 day') AS d`).get() as { d?: string } | undefined;
  return String(row?.d ?? '');
}

/** 某天的日志表导出为纯文本（按 id 正序，一行一条） */
function dbLogText(table: LogTable, start: string, end: string): string {
  const rows = useDb()
    .prepare(`SELECT * FROM ${table} WHERE created_at >= ? AND created_at <= ? ORDER BY id ASC`)
    .all(start, end) as Record<string, unknown>[];
  if (!rows.length) return '';
  return `${rows.map((row) => formatRow(table, row)).join('\n')}\n`;
}

/** 极简 tar 打包（仅普通文件，ustar 格式），用于把整个日期目录压成一个归档 */
function createTar(files: Array<{ name: string; data: Buffer }>): Buffer {
  const blocks: Buffer[] = [];
  for (const { name, data } of files) {
    const header = Buffer.alloc(512);
    header.write(name, 0, 100, 'utf8');
    header.write('0000644\0', 100, 8, 'ascii');
    header.write('0000000\0', 108, 8, 'ascii');
    header.write('0000000\0', 116, 8, 'ascii');
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii');
    header.write(
      `${Math.floor(Date.now() / 1000)
        .toString(8)
        .padStart(11, '0')}\0`,
      136,
      12,
      'ascii',
    );
    header.write('        ', 148, 8, 'ascii'); // 校验和先填空格
    header.write('0', 156, 1, 'ascii'); // 普通文件
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');
    let sum = 0;
    for (const byte of header) sum += byte;
    header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    blocks.push(header, data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) blocks.push(Buffer.alloc(pad));
  }
  blocks.push(Buffer.alloc(1024)); // tar 结束标记
  return Buffer.concat(blocks);
}

/** 组装某日的备份文件：<日期>-logs/{runtime,request,operation,login}.log */
function buildBackupEntries(date: string): Array<{ name: string; data: Buffer }> {
  const start = `${date} 00:00:00`;
  const end = `${date} 23:59:59`;
  const dirName = `${date}-logs`;

  let runtimeText = '';
  const liveRuntime = runtimeLogFile(date);
  if (existsSync(liveRuntime)) {
    try {
      runtimeText = readFileSync(liveRuntime, 'utf-8');
    } catch {
      runtimeText = '';
    }
  }

  return [
    { name: `${dirName}/runtime.log`, data: Buffer.from(runtimeText, 'utf-8') },
    { name: `${dirName}/request.log`, data: Buffer.from(dbLogText('request_logs', start, end), 'utf-8') },
    { name: `${dirName}/operation.log`, data: Buffer.from(dbLogText('operation_logs', start, end), 'utf-8') },
    { name: `${dirName}/login.log`, data: Buffer.from(dbLogText('login_logs', start, end), 'utf-8') },
  ];
}

/** 备份昨日日志：整个 `<日期>-logs/` 目录压成 `<日期>-logs.tar.gz`（已有则跳过，幂等） */
export function backupYesterdayLogs(): { date: string; archive: string | null } {
  const date = yesterdayDate();
  if (!date) return { date: '', archive: null };

  const dir = backupDir();
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, `${date}-logs.tar.gz`);
  if (existsSync(archive)) return { date, archive };

  const entries = buildBackupEntries(date);
  if (entries.every((entry) => entry.data.length === 0)) return { date, archive: null }; // 昨日无任何日志

  writeFileSync(archive, gzipSync(createTar(entries)));

  // 运行日志已打入归档，删除在线文件避免重复占用
  try {
    const live = runtimeLogFile(date);
    if (existsSync(live)) unlinkSync(live);
  } catch {
    /* ignore */
  }
  return { date, archive };
}

/** 清理过期备份：只保留最近 keepDays 天（按文件名日期排序） */
export function pruneBackups(keepDays = BACKUP_KEEP_DAYS): number {
  const dir = backupDir();
  if (!existsSync(dir)) return 0;
  const archives = readdirSync(dir)
    .filter((name) => BACKUP_NAME_RE.test(name))
    .sort();
  const stale = archives.slice(0, Math.max(0, archives.length - keepDays));
  let removed = 0;
  for (const name of stale) {
    try {
      unlinkSync(join(dir, name));
      removed += 1;
    } catch {
      /* ignore */
    }
  }
  return removed;
}

/** 清理过期的在线运行日志文件：只保留最近 keepDays 个日期文件 */
export function pruneRuntimeLogs(keepDays = BACKUP_KEEP_DAYS): number {
  const dir = runtimeLogsDir();
  if (!existsSync(dir)) return 0;
  const files = readdirSync(dir)
    .filter((name) => RUNTIME_NAME_RE.test(name))
    .sort();
  const stale = files.slice(0, Math.max(0, files.length - keepDays));
  for (const name of stale) {
    try {
      unlinkSync(join(dir, name));
    } catch {
      /* ignore */
    }
  }
  return stale.length;
}

/**
 * 按条数封顶：三张日志表各自只保留最新 maxRows 条（按 id 倒序），超出部分删除。
 * 默认取后台设置（默认 10000 条/表）。
 */
export function trimLogRows(maxRows = getLogSettings().maxRows): Record<LogTable, number> {
  const db = useDb();
  const limit = clampLogMaxRows(maxRows);
  const removed = {} as Record<LogTable, number>;
  for (const table of TABLES) {
    const result = db
      .prepare(`DELETE FROM ${table} WHERE id NOT IN (SELECT id FROM ${table} ORDER BY id DESC LIMIT ?)`)
      .run(limit);
    removed[table] = Number(result.changes ?? 0);
  }
  return removed;
}

/** 每日维护入口：备份昨日 → 清理过期备份/运行日志 → 按条数封顶 */
export function runLogMaintenance(): {
  backup: { date: string; archive: string | null };
  trimmed: Record<LogTable, number>;
  prunedBackups: number;
  prunedRuntime: number;
} {
  const backup = backupYesterdayLogs();
  const prunedBackups = pruneBackups();
  const prunedRuntime = pruneRuntimeLogs();
  const trimmed = trimLogRows();
  return { backup, trimmed, prunedBackups, prunedRuntime };
}
