<script setup lang="ts">
import type { AuthorSettings, SiteSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  site?: SiteSettings;
  author?: AuthorSettings;
  stats?: SiteStats;
}>();

const year = new Date().getFullYear();
const siteName = computed(() => props.site?.name || props.site?.title || 'lyblog');
const socials = computed(() => props.author?.socials?.filter((item) => item.url) ?? []);
</script>

<template>
  <footer
    class="border-t border-black/5 bg-white transition-colors duration-300 dark:border-white/10 dark:bg-[var(--ly-card-bg)]"
  >
    <UContainer class="py-12">
      <div class="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
        <div class="max-w-md">
          <div class="flex items-center gap-2.5">
            <img v-if="site?.logo" :src="site.logo" alt="" class="h-8 w-8 rounded-lg" />
            <span class="text-[17px] font-semibold text-highlighted">{{ siteName }}</span>
          </div>
          <p class="mt-3 text-[14px] leading-relaxed text-muted">
            {{ site?.description || '记录技术、生活与一些没想明白的事。' }}
          </p>
          <div class="mt-5 flex flex-wrap items-center gap-4 text-[13px] text-dimmed">
            <span v-if="stats">已运行 {{ stats.runningDays }} 天</span>
            <span v-if="stats">{{ stats.articles }} 篇文章</span>
            <span v-if="site?.icp">{{ site.icp }}</span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-8 text-[14px] sm:grid-cols-3 sm:gap-10">
          <div>
            <p class="mb-3 font-medium text-highlighted">浏览</p>
            <ul class="space-y-2 text-muted">
              <li><NuxtLink to="/articles" class="transition-colors hover:text-primary">全部文章</NuxtLink></li>
              <li><NuxtLink to="/categories" class="transition-colors hover:text-primary">文章分类</NuxtLink></li>
              <li><NuxtLink to="/tags" class="transition-colors hover:text-primary">文章标签</NuxtLink></li>
            </ul>
          </div>
          <div>
            <p class="mb-3 font-medium text-highlighted">更多</p>
            <ul class="space-y-2 text-muted">
              <li><NuxtLink to="/albums" class="transition-colors hover:text-primary">相册</NuxtLink></li>
              <li><NuxtLink to="/links" class="transition-colors hover:text-primary">友链</NuxtLink></li>
              <li><NuxtLink to="/about" class="transition-colors hover:text-primary">关于</NuxtLink></li>
            </ul>
          </div>
          <div>
            <p class="mb-3 font-medium text-highlighted">联系</p>
            <ul class="space-y-2 text-muted">
              <li v-if="author?.email">
                <a :href="`mailto:${author.email}`" class="transition-colors hover:text-primary">{{ author.email }}</a>
              </li>
              <li v-for="item in socials" :key="item.url">
                <a :href="item.url" target="_blank" rel="noopener" class="transition-colors hover:text-primary">{{
                  item.name
                }}</a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <USeparator class="my-8" />

      <div class="flex flex-col items-center justify-between gap-2 text-[13px] text-dimmed sm:flex-row">
        <p>© {{ year }} {{ siteName }}. {{ site?.footerText || '保留所有权利' }}</p>
        <p>Powered by Nuxt 4 · SQLite</p>
      </div>
    </UContainer>
  </footer>
</template>
