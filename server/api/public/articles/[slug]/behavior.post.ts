/**
 * 阅读行为上报（公开接口）。
 *
 * 幂等设计：同一 sessionId + 文章只保留一行，重复上报取进度与时长的最大值，
 * 因此前端可以放心定时上报、页面隐藏与离开时补报，不会重复计数。
 */
interface BehaviorBody {
  sessionId?: unknown;
  progress?: unknown;
  duration?: unknown;
}

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') ?? '';
  const article = getArticleBySlug(slug);
  if (!article) notFound('文章不存在');

  const body = await readJson<BehaviorBody>(event);
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) apiError('会话标识无效', 400);

  const progress = Number(body.progress);
  const duration = Number(body.duration);
  if (!Number.isFinite(progress) || !Number.isFinite(duration)) apiError('阅读数据无效', 400);

  upsertBehavior({
    articleId: article.id,
    sessionId,
    progress,
    duration,
    ip: getClientIp(event),
    ua: getHeader(event, 'user-agent') ?? '',
  });

  return ok({ ok: true });
});
