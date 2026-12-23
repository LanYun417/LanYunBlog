<script setup lang="ts">
const { data } = await useSiteContext();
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
    <HeroBanner :author="data?.author" :stats="data?.stats" :banner="data?.site.banner" />

    <div id="content" class="relative z-10 rounded-t-[28px] bg-(--ly-page-bg) pb-20 pt-8">
      <UContainer>
        <div class="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
          <SidebarPanel
            class="hidden lg:sticky lg:top-20 lg:block lg:self-start"
            :categories="data?.categories"
            :tags="data?.tags"
            :stats="data?.stats"
            :author="data?.author"
          />

          <section>
            <div class="mb-4" data-reveal>
              <h2 class="text-[20px] font-semibold tracking-tight text-highlighted">全部文章</h2>
              <p class="mt-1 text-[13px] text-muted">按发布时间倒序排列</p>
            </div>

            <ArticleList :show-header="false" :page-size="20" />
          </section>
        </div>
      </UContainer>
    </div>
  </div>
</template>
