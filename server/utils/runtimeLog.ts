/**
 * 运行日志：应用运行期输出（console.log / info / warn / error / debug）按天追加写入
 * data/logs/runtime-YYYY-MM-DD.log。
 *
 * 不进数据库——只作为文件被每日备份打进 `<日期>-logs/` 目录里的 runtime.log。
 */
import { appendFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { useDataDir } from './db';

/** 单个运行日志文件大小上限：超过后停止写入，避免异常风暴把磁盘写满 */
const MAX_FILE_BYTES = 64 * 1024 * 1024;

/** 本地时区日期串 YYYY-MM-DD */
function dateStr(date = new Date()): string {
  return date.toLocaleDateString('sv');
}

/** 运行日志目录（data/logs） */
export function runtimeLogsDir(): string {
  return join(useDataDir(), 'logs');
}

/** 指定日期（默认今天）的运行日志文件路径 */
export function runtimeLogFile(date = dateStr()): string {
  return join(runtimeLogsDir(), `runtime-${date}.log`);
}

function formatArg(arg: unknown): string {
  if (arg instanceof Error) return arg.stack || arg.message || String(arg);
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'object' && arg !== null) {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

let busy = false;

/** 追加一行运行日志（任何失败都静默忽略，不影响主流程） */
export function appendRuntimeLog(level: string, args: unknown[]): void {
  if (busy) return;
  busy = true;
  try {
    const dir = runtimeLogsDir();
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const file = runtimeLogFile();
    if (existsSync(file) && statSync(file).size > MAX_FILE_BYTES) return;
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    const line = `${dateStr(now)} ${time} [${level}] ${args.map(formatArg).join(' ')}\n`;
    appendFileSync(file, line, 'utf-8');
  } catch {
    // 运行日志写失败不能影响主流程
  } finally {
    busy = false;
  }
}

let installed = false;

/** 把 console 输出同时写入运行日志文件（保留原有终端输出） */
export function installRuntimeLogConsole(): void {
  if (installed) return;
  installed = true;
  const methods: Array<['log' | 'info' | 'warn' | 'error' | 'debug', string]> = [
    ['log', 'INFO'],
    ['info', 'INFO'],
    ['warn', 'WARN'],
    ['error', 'ERROR'],
    ['debug', 'DEBUG'],
  ];
  for (const [method, level] of methods) {
    const original = console[method].bind(console);
    console[method] = (...args: unknown[]) => {
      original(...args);
      appendRuntimeLog(level, args);
    };
  }
}
