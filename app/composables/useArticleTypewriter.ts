import type { Ref } from 'vue';

/**
 * 文章正文打字机效果。
 *
 * SSR 仍输出完整 HTML（利于 SEO / 首屏），仅客户端在开关开启时重新播放：
 * 文字按字符逐帧追加，图片按文档位置依次淡入；关闭时直接展示原文。
 */
type Segment = { kind: 'text'; node: Text; chars: string[] } | { kind: 'image'; el: HTMLImageElement };

export function useArticleTypewriter(
  containerId: string,
  enabled: Ref<boolean>,
  speed: Ref<number>,
  onComplete: () => void,
): { play: (html: string) => void; stop: () => void } {
  let frame = 0;
  let cancelled = false;

  function stop(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    cancelled = true;
  }

  function play(html: string): void {
    stop();
    cancelled = false;

    const container = document.getElementById(containerId);
    if (!container) return;

    // SSR 输出的是完整正文，客户端接管时先解除待播隐藏，避免闪一下全文再重播
    container.classList.remove('typewriter-pending');

    if (!enabled.value || !html) {
      container.innerHTML = html;
      onComplete();
      return;
    }

    const template = document.createElement('template');
    template.innerHTML = html;
    const fragment = template.content;
    const segments: Segment[] = [];

    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node as Text;
        if (!text.textContent?.trim()) continue;
        segments.push({ kind: 'text', node: text, chars: Array.from(text.textContent) });
        text.nodeValue = '';
      } else if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'IMG') {
        const image = node as HTMLImageElement;
        image.style.opacity = '0';
        image.style.transform = 'translateY(6px)';
        image.style.transition = 'opacity .35s ease, transform .35s ease';
        segments.push({ kind: 'image', el: image });
      }
    }

    container.replaceChildren(fragment);

    let segmentIndex = 0;
    let charIndex = 0;
    const charsPerSecond = Math.max(50, speed.value || 600);
    let lastTime = 0;
    let pendingChars = 0;

    const tick = (now: number): void => {
      if (cancelled) return;
      if (!lastTime) lastTime = now;
      const delta = Math.min(120, Math.max(0, now - lastTime));
      lastTime = now;
      pendingChars += (charsPerSecond * delta) / 1000;
      let budget = Math.floor(pendingChars);
      pendingChars -= budget;

      while (budget > 0 && segmentIndex < segments.length) {
        const segment = segments[segmentIndex];
        if (!segment) break;
        if (segment.kind === 'text') {
          if (charIndex < segment.chars.length) {
            const take = Math.min(budget, segment.chars.length - charIndex);
            segment.node.appendData(segment.chars.slice(charIndex, charIndex + take).join(''));
            charIndex += take;
            budget -= take;
            if (charIndex < segment.chars.length) break;
          }
          segmentIndex += 1;
          charIndex = 0;
        } else {
          segment.el.style.opacity = '1';
          segment.el.style.transform = 'translateY(0)';
          segmentIndex += 1;
          budget -= 1;
        }
      }

      if (segmentIndex < segments.length) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        onComplete();
      }
    };

    frame = requestAnimationFrame(tick);
  }

  onScopeDispose(stop);

  return { play, stop };
}
