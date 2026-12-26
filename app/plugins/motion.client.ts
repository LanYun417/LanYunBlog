import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * 动效基础设施（仅客户端）：
 *
 * 以 GSAP + ScrollTrigger 为核心，提供一组声明式属性：
 * - [data-reveal]              滚动揭示，支持 up/left/right/scale/fade 与 data-reveal-delay
 * - [data-reveal-group]        容器内 [data-reveal-item] 用 ScrollTrigger.batch 交错入场
 * - [data-count-to]            数字滚动计数（SSR 仍是真实值，进入视口后才从 0 滚动）
 * - [data-parallax="0.18"]     滚动视差（数值为视差强度）
 * - [data-progress-bar]        阅读进度条（ScrollTrigger scrub 驱动 scaleX）
 * - [data-hero-timeline]       首屏时间线编排，子元素按顺序标 [data-hero-step]
 * - [data-magnet]              桌面端磁吸按钮微交互（gsap.quickTo）
 *
 * 兜底：保留 IntersectionObserver + MutationObserver + 定时扫描，
 * 避免异步列表 / 移动端长元素导致 IO 不回调时内容卡在隐藏态。
 * 全部动效尊重 prefers-reduced-motion。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ ease: 'power3.out', duration: 0.8 });

  document.documentElement.classList.add(reduced ? 'motion-reduced' : 'motion-ready');
  if (reduced) return { provide: { gsap, ScrollTrigger } };

  let observer: IntersectionObserver | null = null;
  let scheduled = false;
  let sweepTimer: ReturnType<typeof setTimeout> | undefined;
  /** 当前页面创建的 ScrollTrigger 实例，路由切换时统一清理 */
  let pageTriggers: ScrollTrigger[] = [];

  function track(tween: gsap.core.Tween): void {
    const trigger = tween.scrollTrigger;
    if (trigger) pageTriggers.push(trigger);
  }

  /** 路由切换时只清理「触发元素已脱离文档」的 ScrollTrigger，当前页面仍有效的保留 */
  function clearPageTriggers(): void {
    pageTriggers = pageTriggers.filter((trigger) => {
      const target = trigger.trigger as Element | null | undefined;
      if (!target || !target.isConnected) {
        trigger.kill();
        return false;
      }
      return true;
    });
  }

  function inViewport(element: HTMLElement): boolean {
    const rect = element.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    return rect.height > 0 && rect.width > 0 && rect.top < vh && rect.bottom > 0;
  }

  /** 按 data-reveal 的值决定入场偏移，默认向上淡入 */
  function revealVars(element: HTMLElement): gsap.TweenVars {
    switch (element.dataset.reveal) {
      case 'left':
        return { autoAlpha: 0, x: -28 };
      case 'right':
        return { autoAlpha: 0, x: 28 };
      case 'scale':
        return { autoAlpha: 0, scale: 0.94 };
      case 'fade':
        return { autoAlpha: 0 };
      default:
        return { autoAlpha: 0, y: 24 };
    }
  }

  /**
   * 入场补间统一入口：期间临时关闭元素及子项的 CSS transition（避免与 GSAP 逐帧 transform 打架），
   * 并在完成或被 overwrite 打断时恢复，保证 hover 过渡不受影响。
   */
  function animateIn(targets: HTMLElement | HTMLElement[], vars: gsap.TweenVars): void {
    const list = (Array.isArray(targets) ? targets : [targets]) as HTMLElement[];
    const clear = () => {
      for (const el of list) delete el.dataset.revealAnimating;
    };
    for (const el of list) el.dataset.revealAnimating = '1';
    gsap.to(targets, {
      ...vars,
      onComplete: () => {
        clear();
        (vars.onComplete as (() => void) | undefined)?.();
      },
      onInterrupt: () => {
        clear();
        (vars.onInterrupt as (() => void) | undefined)?.();
      },
    });
  }

  function revealNow(element: HTMLElement): void {
    element.dataset.revealDone = '1';
    animateIn(element, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      scale: 1,
      duration: 0.9,
      delay: Number(element.dataset.revealDelay ?? 0),
      overwrite: 'auto',
    });
  }

  function bindReveals(): void {
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          observer?.unobserve(element);
          revealNow(element);
        }
      },
      // threshold 0：移动端长文卡片可达上万 px 高，按比例阈值会永远达不到
      { rootMargin: '0px 0px -8% 0px', threshold: 0 },
    );

    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
      if (element.dataset.revealBound === '1') continue;
      element.dataset.revealBound = '1';
      if (inViewport(element)) {
        element.dataset.revealDone = '1';
        continue;
      }
      gsap.set(element, revealVars(element));
      observer.observe(element);
    }
  }

  /** 兜底清理：绑定后仍未显示且已在视口内的元素强制显示 */
  function sweepStuck(): void {
    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
      if (element.dataset.revealBound !== '1' || element.dataset.revealDone === '1') continue;
      const style = window.getComputedStyle(element);
      if (inViewport(element) && (style.visibility === 'hidden' || style.opacity === '0')) {
        observer?.unobserve(element);
        revealNow(element);
      }
    }
    // 交错子项兜底：仅在 ScrollTrigger.batch 迟迟未触发（如移动端长列表 ST 失联）时补显。
    // 触发线与 batch 的 'top 90%' 对齐，且要求绑定后已过 1.2s，避免和 batch 抢跑导致抖动。
    const now = Date.now();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    for (const element of gsap.utils.toArray<HTMLElement>('[data-reveal-item]')) {
      if (element.dataset.revealShown === '1' || element.dataset.revealItemBound !== '1') continue;
      const boundAt = Number(element.dataset.revealItemBoundAt ?? 0);
      if (now - boundAt < 1200) continue;
      const rect = element.getBoundingClientRect();
      if (!(rect.top < vh * 0.9 && rect.bottom > 0)) continue;
      const style = window.getComputedStyle(element);
      if (style.visibility === 'hidden' || style.opacity === '0') {
        element.dataset.revealShown = '1';
        animateIn(element, { autoAlpha: 1, y: 0, duration: 0.6, overwrite: 'auto' });
      }
    }
  }

  let sweepQueued = false;
  function queueSweep(): void {
    if (sweepQueued) return;
    sweepQueued = true;
    requestAnimationFrame(() => {
      sweepQueued = false;
      sweepStuck();
    });
  }

  /** 容器内子项用 ScrollTrigger.batch 交错入场（列表/卡片网格，支持分页后新增项） */
  function bindStaggerGroups(): void {
    for (const group of gsap.utils.toArray<HTMLElement>('[data-reveal-group]')) {
      const items = gsap.utils.toArray<HTMLElement>('[data-reveal-item]', group).filter((item) => {
        if (item.dataset.revealItemBound === '1') return false;
        if (!inViewport(item)) return true;
        item.dataset.revealItemBound = '1';
        item.dataset.revealShown = '1';
        return false;
      });
      if (!items.length) continue;
      const boundAt = String(Date.now());
      for (const item of items) {
        item.dataset.revealItemBound = '1';
        item.dataset.revealItemBoundAt = boundAt;
      }
      gsap.set(items, { autoAlpha: 0, y: 22 });

      const batch = ScrollTrigger.batch(items, {
        start: 'top 90%',
        once: true,
        onEnter: (entering) => {
          // 跳过已被 sweepStuck 补显的元素，避免同一元素被两套 tween 打断而抖动
          const fresh = entering.filter((item) => (item as HTMLElement).dataset.revealShown !== '1');
          for (const item of fresh) (item as HTMLElement).dataset.revealShown = '1';
          if (!fresh.length) return;
          animateIn(fresh as HTMLElement[], {
            autoAlpha: 1,
            y: 0,
            duration: 0.75,
            stagger: Number(group.dataset.revealStagger ?? 0.07),
            overwrite: 'auto',
          });
        },
      });
      pageTriggers.push(...batch);
    }
  }

  /** 数字滚动计数：进入视口时从 0 补间到目标值，整数自动取整 */
  function bindCounters(): void {
    for (const element of gsap.utils.toArray<HTMLElement>('[data-count-to]')) {
      // 首屏计数由 bindHeroTimeline 统一编排，避免两套动画打架
      if (element.closest('[data-hero-timeline]')) continue;
      if (element.dataset.countBound === '1') continue;
      element.dataset.countBound = '1';

      const target = Number(element.dataset.countTo);
      if (!Number.isFinite(target)) continue;
      const duration = Number(element.dataset.countDuration ?? 1.4);
      const decimals = Number(element.dataset.countDecimals ?? 0);
      const proxy = { value: 0 };

      const trigger = ScrollTrigger.create({
        trigger: element,
        start: 'top 92%',
        once: true,
        onEnter: () => {
          gsap.to(proxy, {
            value: target,
            duration,
            ease: 'power2.out',
            onUpdate: () => {
              element.textContent = decimals ? proxy.value.toFixed(decimals) : String(Math.round(proxy.value));
            },
            onComplete: () => {
              element.textContent = decimals ? target.toFixed(decimals) : String(target);
            },
          });
        },
      });
      pageTriggers.push(trigger);
    }
  }

  /**
   * 滚动视差：元素在其父容器内随滚动轻微位移。
   * 位移以进度中点对称（+strength/2 → -strength/2），使首屏未滚动时位移为 0；
   * 同时按强度放大 scale = 1 + strength，上下各留出 strength/2 的余量，
   * 保证滚到任意位置都不会在容器边缘露出底色。
   */
  function bindParallax(): void {
    for (const element of gsap.utils.toArray<HTMLElement>('[data-parallax]')) {
      if (element.dataset.parallaxBound === '1') continue;
      element.dataset.parallaxBound = '1';

      const strength = Number(element.dataset.parallax ?? 0.15);
      if (!Number.isFinite(strength) || strength <= 0) continue;
      gsap.set(element, { scale: 1 + strength });
      track(
        gsap.fromTo(
          element,
          { yPercent: strength * 50 },
          {
            yPercent: -strength * 50,
            ease: 'none',
            scrollTrigger: {
              trigger: element.parentElement ?? element,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
            },
          },
        ),
      );
    }
  }

  /** 顶部阅读进度条 */
  function bindProgressBar(): void {
    for (const element of gsap.utils.toArray<HTMLElement>('[data-progress-bar]')) {
      if (element.dataset.progressBound === '1') continue;
      element.dataset.progressBound = '1';
      gsap.set(element, { scaleX: 0, transformOrigin: 'left center' });
      track(
        gsap.to(element, {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: { start: 0, end: 'max', scrub: 0.2 },
        }),
      );
    }
  }

  /** 首屏时间线：按顺序淡入 [data-hero-step]，并同步触发其中的数字计数 */
  function bindHeroTimeline(): void {
    for (const hero of gsap.utils.toArray<HTMLElement>('[data-hero-timeline]')) {
      if (hero.dataset.heroBound === '1') continue;
      hero.dataset.heroBound = '1';
      const steps = gsap.utils.toArray<HTMLElement>('[data-hero-step]', hero);
      if (!steps.length) continue;

      // 首屏步骤（如头像带 transition-transform duration-500）同样在补间期间禁用 CSS transition，
      // 避免与 GSAP 的 y 位移打架产生拖尾抖动；时间线结束后恢复 hover 过渡
      for (const step of steps) step.dataset.revealAnimating = '1';
      gsap.set(steps, { autoAlpha: 0, y: 28 });
      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          for (const step of steps) delete step.dataset.revealAnimating;
        },
      });
      steps.forEach((step, index) => {
        tl.to(
          step,
          {
            autoAlpha: 1,
            y: 0,
            duration: index === 0 ? 0.9 : 0.75,
            ...(index === 0 ? { ease: 'back.out(1.2)' } : {}),
          },
          index === 0 ? 0 : '-=0.55',
        );
        if (step.dataset.heroStep === 'stats') tl.addLabel('stats', '<');
      });

      // 统计数字与统计块同步起跑
      const counters = gsap.utils.toArray<HTMLElement>('[data-count-to]', hero);
      if (counters.length && tl.labels.stats !== undefined) {
        counters.forEach((element) => {
          const target = Number(element.dataset.countTo);
          if (!Number.isFinite(target)) return;
          const proxy = { value: 0 };
          tl.to(
            proxy,
            {
              value: target,
              duration: 1.4,
              ease: 'power2.out',
              onUpdate: () => {
                element.textContent = String(Math.round(proxy.value));
              },
              onComplete: () => {
                element.textContent = String(target);
              },
            },
            'stats',
          );
        });
      }
    }
  }

  /** 桌面端磁吸悬停：鼠标靠近时轻微吸附，离开回弹 */
  function bindMagnet(): void {
    if (!finePointer) return;
    for (const element of gsap.utils.toArray<HTMLElement>('[data-magnet]')) {
      if (element.dataset.magnetBound === '1') continue;
      element.dataset.magnetBound = '1';
      const xTo = gsap.quickTo(element, 'x', { duration: 0.35, ease: 'power3.out' });
      const yTo = gsap.quickTo(element, 'y', { duration: 0.35, ease: 'power3.out' });
      element.addEventListener('pointermove', (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        xTo((event.clientX - rect.left - rect.width / 2) * 0.18);
        yTo((event.clientY - rect.top - rect.height / 2) * 0.18);
      });
      element.addEventListener('pointerleave', () => {
        xTo(0);
        yTo(0);
      });
    }
  }

  function bindAll(): void {
    const before = pageTriggers.length;
    bindHeroTimeline();
    bindReveals();
    bindStaggerGroups();
    bindCounters();
    bindParallax();
    bindProgressBar();
    bindMagnet();
    // 只有新增了 ScrollTrigger 才刷新，避免计数补间触发的 DOM 变化导致反复 refresh
    if (pageTriggers.length !== before) ScrollTrigger.refresh();
  }

  function scheduleBind(): void {
    // 水合前操作 SSR 文本会触发计数器与 Vue 首次渲染不一致。
    if (scheduled || nuxtApp.isHydrating) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      bindAll();
      if (!sweepTimer) sweepTimer = setTimeout(sweepStuck, 3000);
    });
  }

  window.addEventListener('scroll', queueSweep, { passive: true });
  window.addEventListener('resize', queueSweep, { passive: true });

  // 异步内容插入后自动补绑，避免列表项停留在隐藏状态；
  // 忽略纯文本节点变化（数字滚动计数会每帧改 textContent，不该反复触发补绑）
  const mutation = new MutationObserver((records) => {
    if (
      records.every((record) =>
        [...record.addedNodes, ...record.removedNodes].every((node) => node.nodeType === Node.TEXT_NODE),
      )
    ) {
      return;
    }
    scheduleBind();
  });
  mutation.observe(document.body, { childList: true, subtree: true });

  onNuxtReady(scheduleBind);
  nuxtApp.hook('page:finish', () => {
    clearPageTriggers();
    window.setTimeout(scheduleBind, 40);
  });

  return {
    provide: { gsap, ScrollTrigger },
  };
});
