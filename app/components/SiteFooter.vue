<script setup lang="ts">
import type { SiteSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  site?: SiteSettings;
  stats?: SiteStats;
}>();

const runtime = computed(() => formatRuntime(props.stats?.runningDays ?? 0));
</script>

<template>
  <footer class="border-t border-(--ly-card-border) bg-(--ly-card-bg)">
    <UContainer
      class="flex flex-col items-center justify-between gap-4 py-7 text-center text-[13px] text-muted sm:flex-row sm:text-left"
    >
      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span v-if="site?.footerText">{{ site.footerText }}</span>
        <component
          :is="site?.icpUrl ? 'a' : 'span'"
          v-if="site?.icp || site?.icpIcon"
          :href="site?.icpUrl || undefined"
          :target="site?.icpUrl ? '_blank' : undefined"
          :rel="site?.icpUrl ? 'noopener noreferrer' : undefined"
          class="inline-flex items-center gap-1.5"
          :class="site?.icpUrl ? 'hover:text-primary' : ''"
        >
          <img v-if="site?.icpIcon" :src="site.icpIcon" alt="备案图标" class="size-4 object-contain" />
          {{ site?.icp }}
        </component>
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
