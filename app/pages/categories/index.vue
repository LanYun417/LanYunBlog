<script setup lang="ts">
import type { CategoryNode } from '#shared/types/blog';

const { data } = await useSiteContext();
const tree = computed(() => data.value?.categories ?? []);
const tags = computed(() => data.value?.tags ?? []);

/** 展开状态：默认全部展开，直观看到层级关系 */
const expanded = ref<Set<number>>(new Set());

watch(tree, expandAll, { immediate: true });

function toggle(id: number): void {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
}

function expandAll(): void {
  const next = new Set<number>();
  const walk = (list: CategoryNode[]): void => {
    for (const node of list) {
      if (node.children.length) {
        next.add(node.id);
        walk(node.children);
      }
    }
  };
  walk(tree.value);
  expanded.value = next;
}

function collapseAll(): void {
  expanded.value = new Set();
}

/** 标签字号分档：文章越多字号越大，形成轻量标签云 */
function tagSize(count: number): string {
  if (count >= 5) return 'text-[17px] font-medium';
  if (count >= 3) return 'text-[15.5px]';
  if (count >= 2) return 'text-[14.5px]';
  return 'text-[13.5px]';
}

const abs = useSeoUrl();

usePageSeo({
  title: '分类与标签',
  description: '按分类与标签浏览文章',
  path: '/categories',
  jsonLd: [
    collectionPageJsonLd('分类与标签', '按分类与标签浏览文章'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '分类与标签', path: '/categories' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-20 sm:pt-24 lg:pt-26">
    <UContainer>
      <CollectionHeader
        illustration="categories"
        title="分类与标签"
        :description="`共 ${data?.stats.categories ?? 0} 个分类 · ${tags.length} 个标签`"
      />

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <section class="blog-panel overflow-hidden" aria-labelledby="section-categories">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-(--ly-card-border) px-4 py-4 sm:px-6"
          >
            <h2 id="section-categories" class="flex items-center gap-2 text-[17px] font-bold">
              <UIcon name="i-lucide-folder-tree" class="size-5 text-primary" />分类
            </h2>
            <div v-if="tree.some((node) => node.children.length)" class="flex gap-1">
              <UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-chevrons-down" @click="expandAll"
                >展开全部</UButton
              >
              <UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-chevrons-up" @click="collapseAll"
                >收起全部</UButton
              >
            </div>
          </div>
          <div v-if="tree.length" class="divide-y divide-(--ly-card-border)">
            <CategoryTreeNode
              v-for="node in tree"
              :key="node.id"
              :node="node"
              :depth="0"
              :expanded="expanded"
              @toggle="toggle"
            />
          </div>
          <UEmpty v-else icon="i-lucide-folder-open" title="还没有分类" class="py-16" />
        </section>

        <section aria-labelledby="section-tags" class="blog-panel p-5 sm:p-6">
          <h2 id="section-tags" class="mb-5 flex items-center gap-2 text-[17px] font-bold">
            <UIcon name="i-lucide-tags" class="size-5 text-primary" />标签
          </h2>
          <div v-if="tags.length" class="flex flex-wrap items-center gap-3">
            <NuxtLink
              v-for="tag in tags"
              :key="tag.id"
              :to="`/tags/${tag.slug}`"
              class="inline-flex items-center gap-2 rounded-xl bg-(--ly-soft-bg) px-3 py-2 text-muted transition-colors hover:bg-primary/10 hover:text-primary"
              :class="tagSize(tag.articleCount)"
            >
              <span class="size-2 shrink-0 rounded-full" :style="{ background: tag.color || '#2f7cf6' }" />
              {{ tag.name }}<span class="text-xs text-dimmed tabular-nums">{{ tag.articleCount }}</span>
            </NuxtLink>
          </div>
          <UEmpty v-else icon="i-lucide-tags" title="还没有标签" />
        </section>
      </div>
    </UContainer>
  </div>
</template>
