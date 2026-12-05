<script setup lang="ts">
const { data } = await useSiteContext();

const site = computed(() => data.value?.site);
const author = computed(() => data.value?.author);

/**
 * 站点级注入：后台可配置全局样式与脚本。
 * 只拼接非空内容，且脚本放在 body 末尾，避免阻塞首屏渲染。
 */
const head = computed(() => {
  const current = site.value;
  if (!current) return {};
  return {
    link: current.favicon ? [{ rel: 'icon', href: current.favicon }] : [],
    meta: [
      { name: 'keywords', content: current.keywords },
      { name: 'description', content: current.description },
    ],
    style: current.globalCss ? [{ innerHTML: current.globalCss }] : [],
    script: current.globalJs ? [{ innerHTML: current.globalJs, tagPosition: 'bodyClose' as const }] : [],
  };
});

useHead(head);
</script>

<template>
  <div class="flex min-h-screen flex-col bg-[var(--ly-page-bg)]">
    <SiteHeader :site="site" :categories="data?.categories ?? []" />
    <main class="flex-1">
      <slot />
    </main>
    <SiteFooter :site="site" :author="author" :stats="data?.stats" />
    <ScrollButtons />
  </div>
</template>
