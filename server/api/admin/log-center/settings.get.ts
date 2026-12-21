/** 日志设置：读取（每张日志表最多保留条数、备份保留天数等） */
export default defineEventHandler((event) => {
  requireAdmin(event);
  const settings = getLogSettings();
  return ok({
    maxRows: settings.maxRows,
    defaultMaxRows: LOG_MAX_ROWS_DEFAULT,
    limits: { min: LOG_MAX_ROWS_MIN, max: LOG_MAX_ROWS_MAX },
    backupKeepDays: BACKUP_KEEP_DAYS,
  });
});
