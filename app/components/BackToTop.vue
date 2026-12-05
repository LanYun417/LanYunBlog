<script setup lang="ts">
/** 返回顶部：环形进度随滚动填充，超过一屏后出现 */
const { y } = useWindowScroll();
const visible = computed(() => y.value > 420);

const radius = 18;
const circumference = 2 * Math.PI * radius;
const progress = ref(0);

useEventListener(window, 'scroll', () => {
  const total = document.documentElement.scrollHeight - window.innerHeight;
  progress.value = total > 0 ? Math.min(1, y.value / total) : 0;
});

function toTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-2 opacity-0"
    leave-active-class="transition duration-150 ease-in"
    leave-to-class="translate-y-2 opacity-0"
  >
    <button
      v-if="visible"
      type="button"
      class="group fixed bottom-6 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary shadow-[0_6px_20px_rgba(16,24,40,0.14)] ring-1 ring-black/5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(16,24,40,0.18)] sm:right-8"
      aria-label="返回顶部"
      @click="toTop"
    >
      <svg class="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" :r="radius" fill="none" stroke="currentColor" stroke-width="2" opacity="0.15" />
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
      <UIcon name="i-lucide-arrow-up" class="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5" />
    </button>
  </Transition>
</template>
