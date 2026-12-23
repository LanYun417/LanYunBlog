<script setup lang="ts">
import type { CategoryNode } from '#shared/types/blog';

const route = useRoute();
const slug = computed(() => String(route.params.slug));
const { data } = await useSiteContext();

const current = computed(() => {
  const walk = (nodes: CategoryNode[]): CategoryNode | undefined => {
    for (const node of nodes) {
      if (node.slug === slug.value) return node;
      const found = walk(node.children);
      if (found) return found;
    }
    return undefined;
  };
  return walk(data.value?.categories ?? []);
});

const abs = useSeoUrl();

usePageSeo({
  title: () => (current.value ? `分类：${current.value.name}` : '文章分类'),
  description: () => current.value?.description || `「${current.value?.name ?? ''}」分类下的全部文章`,
  path: () => `/categories/${slug.value}`,
  jsonLd: () => [
    taxonomyJsonLd('Category', current.value?.name || '分类', current.value?.description),
    collectionPageJsonLd(
      `分类：${current.value?.name ?? ''}`,
      current.value?.description,
      // 用子分类/同层分类作为列表条目（无需额外请求，SiteContext 已有）
      current.value?.children?.length
        ? current.value.children.map((child) => ({ name: child.name, path: `/categories/${child.slug}` }))
        : [{ name: current.value?.name ?? '', path: `/categories/${slug.value}` }],
      abs,
    ),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '文章分类', path: '/categories' },
      { name: current.value?.name ?? '分类', path: `/categories/${slug.value}` },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <div class="mb-6" data-reveal="fade">
        <UBreadcrumb
          :items="[
            { label: '首页', to: '/' },
            { label: '分类', to: '/categories' },
            { label: current?.name || '分类' },
          ]"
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
        <ArticleList
          :category="slug"
          :title="current?.name || '分类'"
          :description="current?.description || `该分类下的文章`"
          :page-size="8"
        />
      </div>
    </UContainer>
  </div>
</template>
