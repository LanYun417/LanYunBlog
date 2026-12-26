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
  <footer class="border-t border-(--ly-card-border) bg-(--ly-card-bg)">
    <UContainer
      class="flex flex-col items-center justify-between gap-4 py-7 text-center text-[13px] text-muted sm:flex-row sm:text-left"
    >
      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>© {{ startYear === year ? year : `${startYear} – ${year}` }} {{ siteName }}</span>
        <span v-if="site?.footerText">{{ site.footerText }}</span>
        <a
          v-if="site?.icp || site?.icpIcon"
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 hover:text-primary"
        >
          <img v-if="site?.icpIcon" :src="site.icpIcon" alt="备案图标" class="size-4 object-contain" />
          {{ site?.icp }}
        </a>
      </div>
      <div class="flex shrink-0 items-center gap-5">
        <span v-if="stats?.runningDays">已运行 {{ runtime }}</span>
        <a href="/rss.xml" class="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
          ><UIcon name="i-lucide-rss" class="size-4" />RSS 订阅</a
        >
      </div>
    </UContainer>
  </footer>
</template>
