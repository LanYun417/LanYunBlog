<script setup lang="ts">
/**
 * 右下角浮动按钮（Lyblog 的做法）：一个按钮两种语义。
 * - 滚动距离不足一屏时，点击「前往底部」，箭头朝下；
 * - 滚动超过一屏后，点击「返回顶部」，箭头翻转朝上；
 * - 外圈细环显示当前阅读进度。
 */
const { y } = useWindowScroll();

const visible = computed(() => y.value > 40);
const isBackTop = computed(() => y.value > 560 || progress.value >= 0.95);

const radius = 17;
const circumference = 2 * Math.PI * radius;
const progress = ref(0);

function updateProgress(): void {
  const total = document.documentElement.scrollHeight - window.innerHeight;
  progress.value = total > 0 ? Math.min(1, window.scrollY / total) : 0;
}
onMounted(updateProgress);
useEventListener(window, 'scroll', updateProgress, { passive: true });
useEventListener(window, 'resize', updateProgress);

function handleClick(): void {
  window.scrollTo({
    top: isBackTop.value ? 0 : document.documentElement.scrollHeight,
    behavior: 'auto',
  });
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-2 opacity-0"
    leave-active-class="transition duration-150 ease-in"
    leave-to-class="translate-y-2 opacity-0"
  >
    <UTooltip v-if="visible" :text="isBackTop ? '返回顶部' : '前往底部'" placement="left">
      <button
        type="button"
        class="icon-action fixed bottom-5 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary shadow-[0_6px_20px_rgba(16,24,40,0.14)] ring-1 ring-black/5 transition-colors duration-300 hover:shadow-[0_10px_28px_rgba(16,24,40,0.18)] dark:bg-[#171a21] dark:ring-white/10 sm:bottom-6 sm:right-8"
        :aria-label="isBackTop ? '返回顶部' : '前往底部'"
        @click="handleClick"
      >
        <svg class="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" :r="radius" fill="none" stroke="currentColor" stroke-width="2" opacity="0.14" />
          <circle
            cx="22"
            cy="22"
            :r="radius"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            :stroke-dasharray="circumference"
            :stroke-dashoffset="circumference * (1 - progress)"
            class="transition-[stroke-dashoffset] duration-150 ease-out"
          />
        </svg>
        <UIcon
          name="i-lucide-arrow-up"
          class="h-4.5 w-4.5 transition-transform duration-300"
          :class="isBackTop ? '' : 'rotate-180'"
        />
      </button>
    </UTooltip>
  </Transition>
</template>
