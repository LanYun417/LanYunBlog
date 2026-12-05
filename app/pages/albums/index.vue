<script setup lang="ts">
import type { Album } from '#shared/types/blog';

const { data: albums } = await useFetch<Album[]>('/api/public/albums');

useSeoMeta({ title: '相册', description: '用照片记录的一些片段' });
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">相册</h1>
        <p class="mt-1.5 text-[14px] text-muted">共 {{ albums?.length ?? 0 }} 个相册</p>
      </header>

      <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink v-for="album in albums ?? []" :key="album.id" :to="`/albums/${album.id}`" class="group block">
          <div class="relative aspect-[4/3] overflow-hidden rounded-2xl bg-elevated">
            <img
              v-if="album.cover"
              :src="album.cover"
              :alt="album.name"
              loading="lazy"
              class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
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
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16"
      />
    </UContainer>
  </div>
</template>
