<script setup lang="ts">
/**
 * 主题切换按钮（后台）。
 * 与客户端共用 @nuxtjs/color-mode 的状态，切换后 Element Plus 的
 * html.dark 变量立即生效，无需刷新。
 */
const { isDark, toggleTheme, label } = useTheme();
</script>

<template>
  <ElTooltip :content="`切换到${isDark ? '浅色' : '夜间'}模式（当前：${label}）`" placement="bottom">
    <ElButton
      text
      class="!px-1.5 !text-[var(--el-text-color-secondary)]"
      :aria-label="`切换到${isDark ? '浅色' : '夜间'}模式`"
      @click="toggleTheme"
    >
      <ElIcon>
        <UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="h-[18px] w-[18px]" />
      </ElIcon>
    </ElButton>
  </ElTooltip>
</template>
