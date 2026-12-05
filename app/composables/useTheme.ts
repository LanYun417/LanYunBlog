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

  const isDark = computed(() => colorMode.value === 'dark');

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
