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
  let sweepTimer: ReturnType<typeof setTimeout> | undefined;

  /** 元素当前是否位于视口内（首屏内容不进观察队列，直接显示） */
  function inViewport(element: HTMLElement): boolean {
    const rect = element.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    return rect.height > 0 && rect.width > 0 && rect.top < vh && rect.bottom > 0;
  }

  function revealNow(element: HTMLElement): void {
    element.dataset.revealDone = '1';
    gsap.to(element, {
      autoAlpha: 1,
      y: 0,
      duration: 0.9,
      delay: Number(element.dataset.revealDelay ?? 0),
    });
  }

  function bindReveals(): void {
    if (reduced) return;

    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          observer?.unobserve(element);
          revealNow(element);
        }
      },
      // 必须用 threshold 0（任意像素进入视口即触发），不能按面积比例：
      // 移动端长文卡片可达上万 px 高，0.08 意味着需要 8% 面积可见（>800px），
      // 超过手机视口能显示的上限，元素永远达不到阈值 → 正文一直隐藏。
      { rootMargin: '0px 0px -8% 0px', threshold: 0 },
    );

    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
      if (element.dataset.revealBound === '1') continue;
      element.dataset.revealBound = '1';
      if (inViewport(element)) {
        // 首屏内直接显示：部分设备上 IntersectionObserver 初始回调不触发
        // （布局延迟、URL 栏收缩等），元素会一直停留隐藏直到用户滚动
        revealNow(element);
        continue;
      }
      gsap.set(element, { autoAlpha: 0, y: 24 });
      observer.observe(element);
    }
  }

  /** 兜底清理：绑定后仍未显示且已在视口内的元素强制显示（IO 失联/长元素场景） */
  function sweepStuck(): void {
    if (reduced) return;
    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
      if (element.dataset.revealBound !== '1' || element.dataset.revealDone === '1') continue;
      const style = window.getComputedStyle(element);
      if (inViewport(element) && (style.visibility === 'hidden' || style.opacity === '0')) {
        observer?.unobserve(element);
        revealNow(element);
      }
    }
  }

  /** 滚动/缩放时兜底扫描（rAF 节流）：即使 IO 不回调，滚到可见区也会显示 */
  let sweepQueued = false;
  function queueSweep(): void {
    if (sweepQueued) return;
    sweepQueued = true;
    requestAnimationFrame(() => {
      sweepQueued = false;
      sweepStuck();
    });
  }

  function scheduleBind(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      bindReveals();
      if (!sweepTimer) sweepTimer = setTimeout(sweepStuck, 3000);
    });
  }

  window.addEventListener('scroll', queueSweep, { passive: true });
  window.addEventListener('resize', queueSweep, { passive: true });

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
