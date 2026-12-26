<script setup lang="ts">
const { data } = await useSiteContext();
const route = useRoute();
const searching = computed(() => Boolean(route.query.q));
const site = computed(() => data.value?.site);

const siteName = computed(() => site.value?.title || site.value?.name || '蓝云博客');
const abs = useSeoUrl();

usePageSeo({
  // 标题已含站名与定位，关掉站点模板的「· 站名」追加
  titleSuffix: false,
  title: () => `${siteName.value} - ${site.value?.description || '记录技术、生活与一些没想明白的事'}`,
  description: () => site.value?.description || '记录技术、生活与一些没想明白的事',
  path: '/',
  image: () => site.value?.banner || '/background.webp',
  siteName,
  jsonLd: () => websiteJsonLd(abs, site.value, data.value?.author),
});
</script>

<template>
  <div>
    <HeroBanner v-if="!searching" :author="data?.author" :stats="data?.stats" :banner="site?.banner" />
    <UContainer
      id="content"
      class="grid scroll-mt-18 items-start gap-6 pb-20 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] xl:gap-8"
      :class="searching ? 'pt-24 lg:pt-28' : 'pt-5 sm:pt-8'"
    >
      <ArticleList :page-size="20" :categories="data?.categories" home />
      <SidebarPanel :categories="data?.categories" :tags="data?.tags" :stats="data?.stats" :author="data?.author" />
    </UContainer>
  </div>
</template>
