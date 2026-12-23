<script setup lang="ts">
const route = useRoute();
const slug = computed(() => String(route.params.slug));
const { data } = await useSiteContext();

const current = computed(() => (data.value?.tags ?? []).find((tag) => tag.slug === slug.value));

const abs = useSeoUrl();

usePageSeo({
  title: () => (current.value ? `标签：${current.value.name}` : '文章标签'),
  description: () => (current.value ? `带有「${current.value.name}」标签的全部文章` : ''),
  path: () => `/tags/${slug.value}`,
  jsonLd: () => [
    taxonomyJsonLd('UserDefinedTag', current.value?.name || '标签'),
    collectionPageJsonLd(`标签：${current.value?.name ?? ''}`),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '文章标签', path: '/tags' },
      { name: current.value?.name ?? '标签', path: `/tags/${slug.value}` },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <div class="mb-6" data-reveal="fade">
        <UBreadcrumb
          :items="[{ label: '首页', to: '/' }, { label: '标签', to: '/tags' }, { label: current?.name || '标签' }]"
        />
      </div>

      <div class="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        <SidebarPanel
          class="hidden lg:sticky lg:top-20 lg:block lg:self-start"
          :categories="data?.categories"
          :tags="data?.tags"
          :stats="data?.stats"
          :author="data?.author"
        />
        <ArticleList :tag="slug" :title="current?.name || '标签'" description="该标签下的文章" :page-size="8" />
      </div>
    </UContainer>
  </div>
</template>
