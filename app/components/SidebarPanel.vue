<script setup lang="ts">
import type { CategoryNode, SiteStats, Tag } from '#shared/types/blog';

const props = defineProps<{
  categories?: CategoryNode[];
  tags?: Tag[];
  stats?: SiteStats;
}>();

const router = useRouter();
const keyword = ref('');

const { data: hot } = await useFetch('/api/public/articles', {
  key: 'sidebar-hot',
  query: { pageSize: 5 },
});

function submit(): void {
  const q = keyword.value.trim();
  if (!q) return;
  router.push({ path: '/articles', query: { q } });
  keyword.value = '';
}

const flatCategories = computed(() => {
  const walk = (nodes: CategoryNode[], depth = 0): Array<CategoryNode & { depth: number }> =>
    nodes.flatMap((node) => [{ ...node, depth }, ...walk(node.children, depth + 1)]);
  return walk(props.categories ?? []).slice(0, 8);
});
</script>

<template>
  <aside class="space-y-5">
    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-2 text-[13px] font-medium text-highlighted">搜索</p>
      <form @submit.prevent="submit">
        <UInput v-model="keyword" icon="i-lucide-search" placeholder="输入关键词" size="md" class="w-full" />
      </form>
      <div v-if="stats" class="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-elevated/60 p-3 text-center">
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.articles }}</p>
          <p class="text-[11px] text-dimmed">文章</p>
        </div>
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.categories }}</p>
          <p class="text-[11px] text-dimmed">分类</p>
        </div>
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.views }}</p>
          <p class="text-[11px] text-dimmed">访问</p>
        </div>
      </div>
    </UCard>

    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">热门文章</p>
      <ul class="space-y-3">
        <li v-for="(item, index) in hot?.items ?? []" :key="item.id">
          <NuxtLink :to="`/articles/${item.slug}`" class="group flex gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold transition-all duration-200 group-hover:scale-110"
              :class="
                index < 3
                  ? 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white'
                  : 'bg-elevated text-dimmed group-hover:bg-primary/15 group-hover:text-primary'
              "
              >{{ index + 1 }}</span
            >
            <span
              class="line-clamp-2 text-[13.5px] leading-snug text-muted transition-colors group-hover:text-primary"
              >{{ item.title }}</span
            >
          </NuxtLink>
        </li>
        <li v-if="!hot?.items?.length" class="text-[13px] text-dimmed">暂无文章</li>
      </ul>
    </UCard>

    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">分类</p>
      <ul class="space-y-1">
        <li v-for="item in flatCategories" :key="item.id">
          <NuxtLink
            :to="`/categories/${item.slug}`"
            class="group flex items-center justify-between rounded-lg px-2 py-1.5 text-[13.5px] text-muted transition-colors hover:bg-elevated hover:text-primary"
          >
            <span :style="{ paddingLeft: `${item.depth * 12}px` }">{{ item.name }}</span>
            <span class="flex items-center gap-1 text-[12px] text-dimmed">
              {{ item.articleCount }}
              <UIcon
                name="i-lucide-chevron-right"
                class="h-3 w-3 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
              />
            </span>
          </NuxtLink>
        </li>
        <li v-if="!flatCategories.length" class="text-[13px] text-dimmed">暂无分类</li>
      </ul>
    </UCard>

    <UCard v-if="tags?.length" :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">标签</p>
      <div class="flex flex-wrap gap-2.5">
        <NuxtLink v-for="tag in tags.slice(0, 14)" :key="tag.id" :to="`/tags/${tag.slug}`">
          <UBadge
            color="neutral"
            variant="soft"
            size="md"
            class="px-2.5 py-1 text-[13px] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary/10 hover:text-primary"
          >
            {{ tag.name }} · {{ tag.articleCount }}
          </UBadge>
        </NuxtLink>
      </div>
    </UCard>
  </aside>
</template>
