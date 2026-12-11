/** 热门分析：阅读进度、活跃时长、完读率与综合热度榜 */
export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(getAnalytics());
});
