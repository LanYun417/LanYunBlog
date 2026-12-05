<script setup lang="ts">
import type { Album, Photo } from '#shared/types/blog';

const route = useRoute();
const id = computed(() => String(route.params.id));

const { data, error } = await useFetch<{ album: Album; photos: Photo[] }>(() => `/api/public/albums/${id.value}`);
if (error.value) throw createError({ statusCode: 404, statusMessage: '相册不存在', fatal: true });

const album = computed(() => data.value?.album);
const photos = computed(() => data.value?.photos ?? []);

const activeIndex = ref(-1);
const lightboxOpen = computed({
  get: () => activeIndex.value >= 0,
  set: (value: boolean) => {
    if (!value) activeIndex.value = -1;
  },
});

const activePhoto = computed(() => (activeIndex.value >= 0 ? photos.value[activeIndex.value] : null));

function open(index: number): void {
  activeIndex.value = index;
}

function move(step: number): void {
  const next = activeIndex.value + step;
  if (next < 0 || next >= photos.value.length) return;
  activeIndex.value = next;
}

const abs = useSeoUrl();

usePageSeo({
  title: () => (album.value ? `相册：${album.value.name}` : '相册'),
  description: () => album.value?.description || '',
  path: () => `/albums/${id.value}`,
  image: () => album.value?.cover || undefined,
  jsonLd: () => [
    galleryJsonLd(
      album.value?.name || '相册',
      photos.value.map((photo) => ({ title: photo.name || photo.description || '', image: photo.url })),
      abs,
    ),
    collectionPageJsonLd(album.value?.name || '相册', album.value?.description),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '相册', path: '/albums' },
      { name: album.value?.name ?? '相册', path: `/albums/${id.value}` },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <div class="mb-6">
        <UBreadcrumb
          :items="[{ label: '首页', to: '/' }, { label: '相册', to: '/albums' }, { label: album?.name || '相册' }]"
        />
      </div>

      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">{{ album?.name }}</h1>
        <p class="mt-1.5 text-[14px] text-muted">{{ album?.description || '暂无描述' }} · {{ photos.length }} 张照片</p>
      </header>

      <div v-if="photos.length" class="columns-2 gap-4 sm:columns-3 lg:columns-4 *:mb-4">
        <button
          v-for="(photo, index) in photos"
          :key="photo.id"
          type="button"
          class="group relative block w-full overflow-hidden rounded-xl bg-elevated"
          @click="open(index)"
        >
          <img
            :src="photo.url"
            :alt="photo.name || album?.name"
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
              <p class="text-[13px]">{{ activePhoto?.name || `${activeIndex + 1} / ${photos.length}` }}</p>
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
