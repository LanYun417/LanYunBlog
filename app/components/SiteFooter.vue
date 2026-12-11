<script setup lang="ts">
import type { SiteSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  site?: SiteSettings;
  stats?: SiteStats;
}>();

const year = new Date().getFullYear();
const siteName = computed(() => props.site?.name || props.site?.title || 'lyblog');
const startYear = computed(() => {
  const value = Number(String(props.site?.startDate ?? '').slice(0, 4));
  return Number.isFinite(value) && value > 0 ? value : year;
});
const runtime = computed(() => formatRuntime(props.stats?.runningDays ?? 0));
</script>

<template>
  <footer
    class="border-t border-black/5 bg-white transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
  >
    <UContainer class="py-7">
      <div class="flex flex-col items-center gap-2 text-center text-[12px] leading-relaxed text-dimmed">
        <p>CopyRight © {{ startYear }} - {{ year }} by {{ siteName }}</p>
        <p v-if="site?.icp">
          <a
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            class="transition-colors hover:text-primary"
            >{{ site.icp }}</a
          >
        </p>
        <p v-if="stats">已运行 {{ runtime }}</p>
      </div>
    </UContainer>
  </footer>
</template>
