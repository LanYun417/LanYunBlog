<script setup lang="ts">
import type { Album } from '#shared/types/blog';

const { data: albums } = await useFetch<Album[]>('/api/public/albums');

const abs = useSeoUrl();

usePageSeo({
  title: '相册',
  description: '用照片记录的一些片段',
  path: '/albums',
  jsonLd: [
    collectionPageJsonLd('相册', '用照片记录的一些片段'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '相册', path: '/albums' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">相册</h1>
        <p class="mt-1.5 text-[14px] text-muted">共 {{ albums?.length ?? 0 }} 个相册</p>
      </header>

      <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="(album, index) in albums ?? []"
          :key="album.id"
          :to="`/albums/${album.id}`"
          class="group block"
          data-reveal
          :data-reveal-delay="(index % 6) * 0.05"
        >
          <div class="relative aspect-4/3 overflow-hidden rounded-2xl bg-elevated">
            <img
              v-if="album.cover"
              :src="album.cover"
              :alt="album.name"
              loading="lazy"
              class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div class="absolute inset-0 bg-linear-to-t from-black/55 via-transparent to-transparent" />
            <span
              class="absolute right-4 top-4 flex h-8 w-8 translate-y-1 items-center justify-center rounded-full bg-white/20 text-white opacity-0 backdrop-blur-sm transition-all duration-200 group-hover:translate-y-0 group-hover:bg-white/30 group-hover:opacity-100"
            >
              <UIcon name="i-lucide-arrow-up-right" class="h-4 w-4" />
            </span>
            <div class="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
              <div>
                <p class="text-[17px] font-medium text-white">{{ album.name }}</p>
                <p class="mt-1 line-clamp-1 text-[12.5px] text-white/70">{{ album.description || '暂无描述' }}</p>
              </div>
              <UBadge color="neutral" variant="soft" class="bg-white/20 text-white">{{ album.photoCount }} 张</UBadge>
            </div>
          </div>
        </NuxtLink>
      </div>

      <UEmpty
        v-if="!albums?.length"
        icon="i-lucide-images"
        title="还没有相册"
        description="登录后台即可创建相册并上传照片。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
      />
    </UContainer>
  </div>
</template>
