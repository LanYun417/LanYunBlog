<script setup lang="ts">
/**
 * 主题切换按钮（客户端）。
 * 与后台共用 @nuxtjs/color-mode 的状态：同一个 <html class="dark">，
 * 因此在任意一端切换，另一端刷新后立即生效。
 */
const { isDark, toggleTheme, label } = useTheme();
</script>

<template>
  <UTooltip :text="`切换到${isDark ? '浅色' : '夜间'}模式（当前：${label}）`">
    <UButton
      :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
      variant="ghost"
      color="neutral"
      class="icon-action rounded-full"
      :aria-label="`切换到${isDark ? '浅色' : '夜间'}模式`"
      @click="toggleTheme"
    />
  </UTooltip>
</template>
