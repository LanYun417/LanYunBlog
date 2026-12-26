<script setup lang="ts">
import { usePublicPhotosApi } from '~/api';

/** 单相册：一个页面展示全部照片，不再有相册层级 */
const { data: photos } = await usePublicPhotosApi();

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

const list = computed(() => photos.value ?? []);

const activeIndex = ref(-1);
const images = computed(() => list.value.map((photo) => ({ src: photo.url, alt: photo.name || photo.description })));
</script>

<template>
  <div class="pb-20 pt-20 sm:pt-24 lg:pt-26">
    <UContainer>
      <CollectionHeader
        illustration="albums"
        title="相册"
        :description="`共 ${list.length} 张照片`"
        detail="用照片记录生活片段"
      />

      <div
        v-if="list.length"
        data-reveal-group
        data-reveal-stagger="0.05"
        class="columns-2 gap-4 sm:columns-3 lg:columns-4 *:mb-4 *:break-inside-avoid"
      >
        <button
          v-for="(photo, index) in list"
          :key="photo.id"
          type="button"
          data-reveal-item
          class="group relative block w-full overflow-hidden rounded-2xl bg-elevated"
          :aria-label="photo.name || `查看照片 ${index + 1}`"
          @click="activeIndex = index"
        >
          <img
            :src="photo.url"
            :alt="photo.name || '相册照片'"
            loading="lazy"
            class="w-full transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <span
            class="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-300 group-hover:bg-black/25"
          >
            <span
              class="flex h-9 w-9 scale-90 items-center justify-center rounded-full bg-white/90 text-primary opacity-0 shadow-sm transition-all duration-200 group-hover:scale-100 group-hover:opacity-100"
            >
              <UIcon name="i-lucide-maximize-2" class="h-4 w-4" />
            </span>
          </span>
          <!-- 照片名称与描述：底部渐变浮层，移动端同样可见 -->
          <span
            v-if="photo.name || photo.description"
            class="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 via-black/35 to-transparent px-3 pb-2.5 pt-9 text-left"
          >
            <span v-if="photo.name" class="block truncate text-[13px] font-medium text-white">{{ photo.name }}</span>
            <span v-if="photo.description" class="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-white/80">
              {{ photo.description }}
            </span>
          </span>
        </button>
      </div>

      <UEmpty
        v-else
        icon="i-lucide-image"
        title="相册还是空的"
        description="照片发布后会出现在这里。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
      />

      <PhotoLightbox v-model="activeIndex" :images="images" />
    </UContainer>
  </div>
</template>
