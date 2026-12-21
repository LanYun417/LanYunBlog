/**
 * 日志维护定时器（替代 nitro scheduledTasks——该实验特性在本项目未生效）。
 *
 * 1. 每天本地 00:00 执行每日维护：备份昨日日志（<日期>-logs.tar.gz）+ 清理过期备份（保留 7 天）
 *    + 清理过期运行日志文件 + 按条数封顶；启动时也会检查补跑（覆盖午夜后重启的场景），
 *    data/log-backup/.last-run 守卫保证每天最多跑一次，重启不重复备份。
 * 2. 每 15 分钟按后台设置（默认每表 10000 条）裁剪三张日志表，避免被流量/扫描刷爆。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { useDataDir } from '../utils/db';
import { BACKUP_KEEP_DAYS, runLogMaintenance, trimLogRows } from '../utils/logMaintenance';

const TICK_MS = 15 * 60 * 1000;

function lastRunFile(): string {
  return join(useDataDir(), 'log-backup', '.last-run');
}

/** 今天的日期串（本地时区） */
function today(): string {
  return new Date().toLocaleDateString('sv'); // YYYY-MM-DD
}

function lastRunDay(): string {
  try {
    const file = lastRunFile();
    return existsSync(file) ? readFileSync(file, 'utf-8').trim() : '';
  } catch {
    return '';
  }
}

function markRun(): void {
  try {
    mkdirSync(join(useDataDir(), 'log-backup'), { recursive: true });
    writeFileSync(lastRunFile(), today());
  } catch {
    // 守卫文件写失败不影响维护本身（最坏多跑一次，逻辑幂等）
  }
}

/** 今天未执行过则执行一次每日维护（备份昨日 + 清理过期备份 + 按条数封顶） */
function runDailyIfNeeded(): void {
  if (lastRunDay() === today()) return;
  try {
    const result = runLogMaintenance();
    const trimmed = Object.values(result.trimmed).reduce((sum, n) => sum + n, 0);
    console.log(
      `[log-maintenance] 备份 ${result.backup.archive ?? '无（昨日无日志）'}，` +
        `清理过期备份 ${result.prunedBackups} 个、过期运行日志 ${result.prunedRuntime} 个，` +
        `按条数封顶清理 ${trimmed} 条（备份保留 ${BACKUP_KEEP_DAYS} 天）`,
    );
  } catch (error) {
    console.error('[log-maintenance] 执行失败：', error);
  }
  markRun();
}

/** 按后台设置的条数上限裁剪三张日志表（每 15 分钟一次） */
function trimNow(): void {
  try {
    const trimmed = trimLogRows();
    const count = Object.values(trimmed).reduce((sum, n) => sum + n, 0);
    if (count) console.log(`[log-maintenance] 按条数封顶清理 ${count} 条日志`);
  } catch (error) {
    console.error('[log-maintenance] 按条数裁剪失败：', error);
  }
}

/** 距离下一个本地 00:00 的毫秒数 */
function msUntilNextMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

export default defineNitroPlugin((nitroApp) => {
  // 启动即检查：覆盖「进程在午夜后重启」的场景（补跑昨日备份）
  runDailyIfNeeded();

  // 每 15 分钟按设置裁剪日志（默认每表 10000 条）
  const trimTimer = setInterval(trimNow, TICK_MS);
  (trimTimer as unknown as { unref?: () => void }).unref?.();

  // 精确到本地 00:00 触发每日维护，然后安排下一天
  let midnightTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleMidnight = (): void => {
    midnightTimer = setTimeout(() => {
      runDailyIfNeeded();
      scheduleMidnight();
    }, msUntilNextMidnight());
    (midnightTimer as unknown as { unref?: () => void }).unref?.();
  };
  scheduleMidnight();

  nitroApp.hooks.hook('close', () => {
    clearInterval(trimTimer);
    if (midnightTimer) clearTimeout(midnightTimer);
  });
});
