import { toValue, type MaybeRefOrGetter } from 'vue';

/**
 * 文章阅读行为采集。
 *
 * 比桌面版更稳的地方：
 * - 只统计「可见标签页」的活跃时长，切到后台不计时；
 * - 滚动进度用节流，且只保留最大值；
 * - 同一访问会话用 sessionStorage 标识，服务端 UPSERT 幂等；
 * - 离开页面用 pagehide + sendBeacon，不依赖 beforeunload 里的异步 fetch。
 */
export function useReadingBehavior(slugSource: MaybeRefOrGetter<string | undefined>): void {
  if (import.meta.server) return;

  const slugRef = computed(() => toValue(slugSource));
  let cleanup: (() => void) | null = null;

  function start(slug: string): () => void {
    const key = `lyblog-read-${slug}`;
    let sessionId = sessionStorage.getItem(key) ?? '';
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) {
      sessionId =
        globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 18)}`;
      sessionStorage.setItem(key, sessionId);
    }

    const endpoint = `/api/public/articles/${encodeURIComponent(slug)}/behavior`;
    let maxProgress = 0;
    let activeSeconds = 0;
    let lastActiveAt = Date.now();

    const measure = (): void => {
      const now = Date.now();
      if (!document.hidden) activeSeconds += (now - lastActiveAt) / 1000;
      lastActiveAt = now;
    };

    const flush = (beacon = false): void => {
      const payload = JSON.stringify({
        sessionId,
        progress: Math.round(maxProgress),
        duration: Math.round(activeSeconds),
      });
      if (beacon && navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }));
        return;
      }
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {
        /* 行为数据可丢，不影响阅读 */
      });
    };

    const onScroll = useThrottleFn(() => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const current = total > 0 ? Math.min(100, Math.round((window.scrollY / total) * 100)) : 0;
      if (current > maxProgress) maxProgress = current;
    }, 300);

    const onVisibility = (): void => {
      if (document.hidden) {
        measure();
        flush(true);
      } else {
        lastActiveAt = Date.now();
      }
    };

    const stops = [
      useEventListener(window, 'scroll', onScroll, { passive: true }),
      useEventListener(document, 'visibilitychange', onVisibility),
      useEventListener(window, 'pagehide', () => {
        measure();
        flush(true);
      }),
    ];

    const timer = window.setInterval(() => {
      measure();
      flush();
    }, 5000);

    return () => {
      window.clearInterval(timer);
      stops.forEach((stop) => stop());
      measure();
      flush();
    };
  }

  watch(
    slugRef,
    (value) => {
      cleanup?.();
      cleanup = value ? start(value) : null;
    },
    { immediate: true, flush: 'post' },
  );

  onScopeDispose(() => {
    cleanup?.();
    cleanup = null;
  });
}
