/**
 * 日志维护定时器（替代 nitro scheduledTasks——该实验特性在本项目未生效）。
 *
 * 每 15 分钟 tick 一次，结合 data/log-backup/.last-run 守卫文件：
 * - 跨过午夜（或重启后今天还没执行过）即执行一次维护
 *   = 备份昨日日志（JSONL + gzip）+ 清理 7 天前数据
 * - last-run 保证每天最多执行一次，重启不会重复跑
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runLogMaintenance } from '../utils/logMaintenance';

const BACKUP_DIR = 'data/log-backup';
const LAST_RUN_FILE = join(BACKUP_DIR, '.last-run');
const TICK_MS = 15 * 60 * 1000;

/** 今天的日期串（本地时区） */
function today(): string {
  return new Date().toLocaleDateString('sv'); // YYYY-MM-DD
}

function lastRunDay(): string {
  try {
    return existsSync(LAST_RUN_FILE) ? readFileSync(LAST_RUN_FILE, 'utf-8').trim() : '';
  } catch {
    return '';
  }
}

function markRun(): void {
  try {
    mkdirSync(BACKUP_DIR, { recursive: true });
    writeFileSync(LAST_RUN_FILE, today());
  } catch {
    // 守卫文件写失败不影响维护本身（最坏多跑一次，逻辑幂等）
  }
}

/** 今天未执行过则执行一次维护 */
function runOnce(): void {
  if (lastRunDay() === today()) return;
  try {
    // 策略来自 runtimeConfig：访问日志按条数封顶、登录/操作按天数
    const config = useRuntimeConfig();
    const result = runLogMaintenance({
      keepDays: Number(config.logRetainDays) || 7,
      maxRequestRows: Number(config.logMaxRequestRows) || 10000,
    });
    const removed = Object.values(result.purged).reduce((sum, n) => sum + n, 0);
    const backup = result.backup ?? { date: '', files: [] };
    console.log(
      `[log-maintenance] 备份 ${backup.files.length} 个文件（${backup.date || '无数据'}），清理 ${removed} 条日志`,
    );
  } catch (error) {
    console.error('[log-maintenance] 执行失败：', error);
  }
  markRun();
}

export default defineNitroPlugin((nitroApp) => {
  // 启动即检查一次：覆盖「进程在午夜后重启」的场景（补跑昨日备份）
  runOnce();

  const timer = setInterval(runOnce, TICK_MS);
  nitroApp.hooks.hook('close', () => clearInterval(timer));
});
