/** 把站点运行天数转换成「x年x个月x天」，与桌面版 lyblog 的展示一致 */
export function formatRuntime(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return '0年0个月0天';
  const years = Math.floor(days / 365);
  const rest = days % 365;
  const months = Math.floor(rest / 30);
  return `${years}年${months}个月${rest % 30}天`;
}
