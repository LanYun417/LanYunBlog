/**
 * 全站主题（浅色 / 夜间模式）统一入口。
 *
 * 客户端（Nuxt UI）与后台（Element Plus）共用 @nuxtjs/color-mode 的状态：
 * 它在 <html> 上挂 `dark` class 并写入 localStorage，
 * Nuxt UI 走 Tailwind 的 dark 变体，Element Plus 走 html.dark 的 CSS 变量，
 * 因此两端天然同步，不需要额外的跨端广播。
 */
export function useTheme() {
  const colorMode = useColorMode();

  /** color-mode 自身解析出的明暗（SSR 时只能是 fallback，客户端偶发滞后于插件初始化） */
  const modeDark = computed(() => colorMode.value === 'dark');

  /*
   * 兜底真值：以 <html> 上的 dark 类为准。
   * colorMode.value 在 SSR 恒为 fallback（浅色），客户端插件初始化可能晚于首屏渲染，
   * 导致按钮图标/文案停留在 SSR 浅色态——表现为深色页面上显示黑色月亮按钮。
   * 挂载后用 MutationObserver 盯 html 的 class，保证状态与真实渲染一致。
   */
  const htmlDark = ref(false);
  const hydrated = ref(false);

  if (import.meta.client) {
    onMounted(() => {
      const sync = () => {
        htmlDark.value = document.documentElement.classList.contains('dark');
        hydrated.value = true;
      };
      sync();
      new MutationObserver(sync).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });
    });
  }

  const isDark = computed(() => (hydrated.value ? htmlDark.value : modeDark.value));

  /** 三态循环：跟随系统 → 浅色 → 夜间 */
  function cycleTheme(): void {
    const current = colorMode.preference;
    if (current === 'system') colorMode.preference = 'light';
    else if (current === 'light') colorMode.preference = 'dark';
    else colorMode.preference = 'system';
  }

  function toggleTheme(): void {
    colorMode.preference = isDark.value ? 'light' : 'dark';
  }

  const label = computed(() => {
    if (colorMode.preference === 'system') return '跟随系统';
    return isDark.value ? '夜间模式' : '浅色模式';
  });

  const icon = computed(() => {
    if (colorMode.preference === 'system') return 'i-lucide-monitor';
    return isDark.value ? 'i-lucide-moon' : 'i-lucide-sun';
  });

  return { colorMode, isDark, toggleTheme, cycleTheme, label, icon };
}
