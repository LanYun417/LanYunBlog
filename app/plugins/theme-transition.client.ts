/**
 * 主题切换平滑过渡。
 *
 * 切换颜色模式时给 <html> 临时加 theme-switching 类（约 350ms），
 * 期间全站所有元素的颜色类属性（背景/边框/文字/阴影/滤镜）统一补间，
 * 到期移除，恢复各元素自身的 hover 过渡，不干扰常规交互动画。
 */
export default defineNuxtPlugin(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colorMode = useColorMode();
  let timer: number | undefined;

  // flush: 'sync' 关键：必须在 @nuxtjs/color-mode 的 pre-flush watcher 修改 html.dark
  // 之前同步挂上过渡类；否则 dark class 已切换完成才补类，浏览器不产生补间（表现为硬切）。
  watch(
    () => colorMode.value,
    () => {
      const root = document.documentElement;
      root.classList.add('theme-switching');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.classList.remove('theme-switching'), 350);
    },
    { flush: 'sync' },
  );
});
