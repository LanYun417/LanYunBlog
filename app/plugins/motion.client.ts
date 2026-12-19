import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * 动效基础设施（仅客户端）：
 * 1. 注册 ScrollTrigger，统一缓动与时长；
 * 2. 为 [data-reveal] 元素挂 IntersectionObserver，进入视口时淡入上移；
 * 3. 用 MutationObserver 兜底：列表数据是异步到达的，元素可能晚于初始化插入；
 * 4. 尊重 prefers-reduced-motion —— 直接跳过所有位移与隐藏。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ ease: 'power3.out', duration: 0.8 });

  document.documentElement.classList.add(reduced ? 'motion-reduced' : 'motion-ready');

  let observer: IntersectionObserver | null = null;
  let scheduled = false;

  function bindReveals(): void {
    if (reduced) return;

    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          observer?.unobserve(element);
          gsap.to(element, {
            autoAlpha: 1,
            y: 0,
            duration: 0.9,
            delay: Number(element.dataset.revealDelay ?? 0),
          });
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );

    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
      if (element.dataset.revealBound === '1') continue;
      element.dataset.revealBound = '1';
      gsap.set(element, { autoAlpha: 0, y: 24 });
      observer.observe(element);
    }
  }

  function scheduleBind(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      bindReveals();
    });
  }

  // 异步内容插入后自动补绑，避免列表项停留在隐藏状态
  const mutation = new MutationObserver(scheduleBind);
  mutation.observe(document.body, { childList: true, subtree: true });

  nuxtApp.hook('app:mounted', scheduleBind);
  nuxtApp.hook('page:finish', () => {
    window.setTimeout(scheduleBind, 40);
  });

  return {
    provide: { gsap, ScrollTrigger },
  };
});
