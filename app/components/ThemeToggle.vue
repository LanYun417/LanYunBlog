<script setup lang="ts">
/**
 * 主题切换按钮（客户端）。
 * 与后台共用 @nuxtjs/color-mode 的状态：同一个 <html class="dark">，
 * 因此在任意一端切换，另一端刷新后立即生效。
 *
 * transparent：头部是否处于「压在主视觉图上」的透明态——
 * 决定图标用白色（透明态）还是语义色（实底态），与搜索按钮保持一致；
 * 不传参时 Nuxt UI neutral 自带的深色文字在夜间模式下会糊成黑块。
 */
const props = defineProps<{
  transparent?: boolean;
}>();

const { isDark, toggleTheme, label } = useTheme();
</script>

<template>
  <UTooltip :text="`切换到${isDark ? '浅色' : '夜间'}模式（当前：${label}）`">
    <UButton
      :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
      variant="ghost"
      color="neutral"
      class="icon-action rounded-full"
      :class="
        props.transparent ? 'text-white hover:bg-white/15' : 'text-muted hover:bg-elevated hover:text-highlighted'
      "
      :aria-label="`切换到${isDark ? '浅色' : '夜间'}模式`"
      @click="toggleTheme"
    />
  </UTooltip>
</template>
