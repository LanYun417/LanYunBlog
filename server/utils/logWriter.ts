import type { H3Event } from 'h3';
import { getClientIp, lookupLocation } from './log';

/**
 * 日志写入：内存队列 + 定时/满批事务落盘。
 *
 * 原来每个请求结束都同步 INSERT 一次 SQLite——WAL 下写也会拿写锁，
 * 高并发时请求尾部排队，且每个请求一次 fsync 级开销。
 * 现在先入内存队列，500ms 或累积 200 条时用一个事务批量写入，
 * 把 N 次写放大压到 1 次；日志允许极端情况下丢少量（不影响业务）。
 */

type Row = Array<string | number>;
type Table = 'request_logs' | 'login_logs' | 'operation_logs';

const FLUSH_INTERVAL = 500;
const FLUSH_THRESHOLD = 200;
/** 队列上限：日志可丢，但内存不能无限涨 */
const MAX_QUEUE = 5000;

const SQL: Record<Table, string> = {
  request_logs: `INSERT INTO request_logs (method, path, status, duration, ip, location, isp, ua, size)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  login_logs: `INSERT INTO login_logs (success, ip, location, isp, ua, reason)
               VALUES (?, ?, ?, ?, ?, ?)`,
  operation_logs: `INSERT INTO operation_logs (action, target, method, path, status, ip, location, isp, ua, detail)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
};

/**
 * 访客归属地按 IP 去重独立记录（与请求日志解耦，清空日志后地域数据仍保留）。
 * 内网/未知/空归属地不入库，避免本机访问污染地图数据。
 */
const UPSERT_VISITOR = `INSERT INTO visitor_locations (ip, location, isp, visits, first_seen, last_seen)
  VALUES (?, ?, ?, 1, datetime('now', 'localtime'), datetime('now', 'localtime'))
  ON CONFLICT(ip) DO UPDATE SET
    visits = visitor_locations.visits + 1,
    last_seen = datetime('now', 'localtime'),
    location = excluded.location,
    isp = excluded.isp`;

function validVisitorLocation(location: string): boolean {
  return Boolean(location) && location !== '内网地址' && location !== '未知';
}

const queues: Record<Table, Row[]> = {
  request_logs: [],
  login_logs: [],
  operation_logs: [],
};

let timer: ReturnType<typeof setTimeout> | null = null;

function enqueue(table: Table, row: Row): void {
  const queue = queues[table];
  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push(row);
  if (queue.length >= FLUSH_THRESHOLD) flushLogs();
  else schedule();
}

function schedule(): void {
  if (timer) return;
  timer = setTimeout(flushLogs, FLUSH_INTERVAL);
  // 定时器不应阻止进程退出
  (timer as unknown as { unref?: () => void }).unref?.();
}

/** 把队列里的日志批量写入数据库（事务）。进程关闭前应由插件显式调用。 */
export function flushLogs(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  let db: ReturnType<typeof useDb>;
  try {
    db = useDb();
  } catch {
    return; // 数据库不可用：丢弃本批，不影响业务
  }

  for (const table of Object.keys(queues) as Table[]) {
    const batch = queues[table].splice(0, queues[table].length);
    if (!batch.length) continue;
    try {
      db.exec('BEGIN');
      const stmt = db.prepare(SQL[table]);
      for (const row of batch) stmt.run(...row);

      // request_logs 每行 [method, path, status, duration, ip, location, isp, ua, size]
      // 同步把有效归属地按 IP 去重写入 visitor_locations（同事务，失败一起回滚）
      if (table === 'request_logs') {
        const upsert = db.prepare(UPSERT_VISITOR);
        for (const row of batch) {
          const ip = String(row[4] ?? '');
          const location = String(row[5] ?? '');
          const isp = String(row[6] ?? '');
          if (!ip || !validVisitorLocation(location)) continue;
          upsert.run(ip, location, isp);
        }
      }

      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      console.error(`[logWriter] ${table} 批量写入失败（${batch.length} 条已丢弃）：`, error);
    }
  }
}

export interface RequestLogInput {
  method: string;
  path: string;
  status: number;
  duration: number;
  size: number;
  ua: string;
  ip: string;
  location: string;
  isp: string;
}

export function writeRequestLog(input: RequestLogInput): void {
  enqueue('request_logs', [
    input.method,
    input.path,
    input.status,
    input.duration,
    input.ip,
    input.location,
    input.isp,
    input.ua.slice(0, 400),
    input.size,
  ]);
}

export interface LoginLogInput {
  success: boolean;
  ip: string;
  location: string;
  isp: string;
  ua: string;
  reason: string;
}

export function writeLoginLog(input: LoginLogInput): void {
  enqueue('login_logs', [
    input.success ? 1 : 0,
    input.ip,
    input.location,
    input.isp,
    input.ua.slice(0, 400),
    input.reason,
  ]);
}

export interface OperationLogInput {
  action: string;
  target: string;
  method: string;
  path: string;
  status: number;
  ip: string;
  location: string;
  isp: string;
  ua: string;
  detail: string;
}

export function writeOperationLog(input: OperationLogInput): void {
  enqueue('operation_logs', [
    input.action,
    input.target,
    input.method,
    input.path,
    input.status,
    input.ip,
    input.location,
    input.isp,
    input.ua.slice(0, 400),
    input.detail.slice(0, 2000),
  ]);
}

/** 从请求事件中提取 IP、UA 与归属地，归属地查询是异步的 */
export async function describeRequest(event: H3Event): Promise<{
  ip: string;
  location: string;
  isp: string;
  ua: string;
}> {
  const ip = getClientIp(event);
  const ua = getHeader(event, 'user-agent') ?? '';
  const geo = await lookupLocation(ip);
  return { ip, location: geo.location, isp: geo.isp, ua };
}

/** 记录一次登录尝试（成功或失败） */
export async function logLoginAttempt(event: H3Event, success: boolean, reason: string): Promise<void> {
  const { ip, location, isp, ua } = await describeRequest(event);
  writeLoginLog({ success, ip, location, isp, ua, reason });
}
