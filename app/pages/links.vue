<script setup lang="ts">
import type { Link } from '#shared/types/blog';

const { data: links, refresh } = await useFetch<Link[]>('/api/public/links');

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
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">友情链接</h1>
          <p class="mt-1.5 text-[14px] text-muted">互联网上的一些邻居，共 {{ links?.length ?? 0 }} 个</p>
        </div>
        <UButton icon="i-lucide-plus" label="申请友链" variant="outline" color="primary" @click="applyOpen = true" />
      </header>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <a
          v-for="(item, index) in links ?? []"
          :key="item.id"
          data-reveal
          :data-reveal-delay="(index % 6) * 0.05"
          :href="item.url"
          target="_blank"
          rel="noopener"
          class="group flex items-start gap-4 rounded-2xl border border-black/6 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md dark:border-white/10 dark:bg-(--ly-card-bg)"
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
        description="登录后台可以添加友情链接。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
      />

      <LinkApplyModal v-model:open="applyOpen" @submitted="refresh()" />
    </UContainer>
  </div>
</template>
