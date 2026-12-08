/**
 * 进程退出前把日志队列落盘。
 * logWriter 改为「内存队列 + 批量事务」后，正常关闭（Nitro close hook）
 * 与异常退出（process exit）都需要最后 flush 一次，避免丢尾部日志。
 */
import { flushLogs } from '../utils/logWriter';

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('close', flushLogs);
  // DatabaseSync 全同步，exit 回调里可以安全落盘
  process.once('exit', flushLogs);
});
