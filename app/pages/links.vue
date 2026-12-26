<script setup lang="ts">
import { usePublicLinksApi } from '~/api';

const { data: links, refresh } = await usePublicLinksApi();

const applyOpen = ref(false);
const abs = useSeoUrl();

usePageSeo({
  title: '友情链接',
  description: '一些值得一看的站点',
  path: '/links',
  jsonLd: [
    collectionPageJsonLd('友情链接', '一些值得一看的站点'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '友情链接', path: '/links' },
    ]),
  ],
});

function initial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}
</script>

<template>
  <div class="pb-20 pt-20 sm:pt-24 lg:pt-26">
    <UContainer>
      <CollectionHeader
        illustration="links"
        title="友情链接"
        :description="`共 ${links?.length ?? 0} 个站点`"
        detail="互联网上的邻居"
      >
        <template #action>
          <UButton
            icon="i-lucide-plus"
            label="申请友链"
            size="sm"
            class="shrink-0 rounded-lg bg-[#3468dc] px-2.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2551bc] sm:px-3.5 sm:text-sm"
            @click="applyOpen = true"
          />
        </template>
      </CollectionHeader>

      <div data-reveal-group data-reveal-stagger="0.07" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <a
          v-for="item in links ?? []"
          :key="item.id"
          data-reveal-item
          :href="item.url"
          target="_blank"
          rel="noopener"
          class="blog-panel group flex items-center gap-4 p-5 transition-[border-color,box-shadow] hover:border-primary/25 hover:shadow-md sm:p-6"
        >
          <img
            v-if="item.avatar"
            :src="item.avatar"
            :alt="item.name"
            class="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <span
            v-else
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-[18px] font-semibold text-primary"
            >{{ initial(item.name) }}</span
          >

          <span class="min-w-0">
            <span class="flex items-center gap-1 text-[15.5px] font-medium text-highlighted group-hover:text-primary">
              {{ item.name }}
              <UIcon
                name="i-lucide-arrow-up-right"
                class="h-3.5 w-3.5 -translate-x-1 translate-y-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100"
              />
            </span>
            <span class="mt-1 block line-clamp-2 text-[13px] leading-relaxed text-muted">{{
              item.description || '暂无描述'
            }}</span>
          </span>
        </a>
      </div>

      <UEmpty
        v-if="!links?.length"
        icon="i-lucide-link"
        title="还没有友链"
        description="欢迎申请成为第一个邻居。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
      />

      <LinkApplyModal v-model:open="applyOpen" @submitted="refresh()" />
    </UContainer>
  </div>
</template>
