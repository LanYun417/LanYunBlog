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

/** 灯箱：点击照片打开，左右切换 */
const lightboxOpen = ref(false);
const activeIndex = ref(-1);
const activePhoto = computed(() => (activeIndex.value >= 0 ? list.value[activeIndex.value] : null));

function open(index: number): void {
  activeIndex.value = index;
  lightboxOpen.value = true;
}

function move(step: number): void {
  const next = activeIndex.value + step;
  if (next < 0 || next >= list.value.length) return;
  activeIndex.value = next;
}
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">相册</h1>
        <p class="mt-1.5 text-[14px] text-muted">用照片记录的一些片段，共 {{ list.length }} 张</p>
      </header>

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
          class="group relative block w-full overflow-hidden rounded-xl bg-elevated"
          @click="open(index)"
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
        description="登录后台即可上传照片。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
      />

      <UModal
        v-model:open="lightboxOpen"
        dismissible
        :ui="{ content: 'bg-transparent ring-0 shadow-none', overlay: 'bg-black/80' }"
      >
        <template #content>
          <div class="flex flex-col items-center gap-3 p-4">
            <img
              v-if="activePhoto"
              :src="activePhoto.url"
              :alt="activePhoto.name"
              class="max-h-[76vh] rounded-xl object-contain"
            />
            <div class="flex items-center gap-4 text-white/80">
              <UButton
                icon="i-lucide-chevron-left"
                color="neutral"
                variant="ghost"
                class="text-white hover:bg-white/15"
                @click="move(-1)"
              />
              <div class="max-w-xl text-center text-white/80">
                <p class="text-[13px]">{{ activePhoto?.name || `${activeIndex + 1} / ${list.length}` }}</p>
                <p v-if="activePhoto?.description" class="mt-1 text-[12.5px] leading-relaxed text-white/65">
                  {{ activePhoto.description }}
                </p>
              </div>
              <UButton
                icon="i-lucide-chevron-right"
                color="neutral"
                variant="ghost"
                class="text-white hover:bg-white/15"
                @click="move(1)"
              />
            </div>
          </div>
        </template>
      </UModal>
    </UContainer>
  </div>
</template>
