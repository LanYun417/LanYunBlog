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

function hostname(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '';
}

const stamps = ['#407ae1', '#179689', '#9567cd', '#e57944', '#5275c8', '#ba5488'];
const failed = ref(new Set<number>());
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
          class="blog-panel group flex items-center gap-4 p-5 transition-[border-color,box-shadow,translate] hover:border-primary/25 hover:shadow-md motion-safe:hover:-translate-y-0.5 sm:p-6"
        >
          <span
            class="stamp grid size-16 shrink-0 place-items-center p-2"
            :style="{ '--stamp': stamps[item.id % stamps.length] }"
            aria-hidden="true"
          >
            <img
              v-if="item.avatar && !failed.has(item.id)"
              :src="item.avatar"
              alt=""
              class="size-12 rounded-lg object-cover"
              @error="failed.add(item.id)"
            />
            <span v-else class="blog-display text-[26px] font-bold text-(--stamp) dark:text-white">{{
              initial(item.name)
            }}</span>
          </span>

          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-2 text-[17px] font-bold text-highlighted group-hover:text-primary">
              <span class="truncate">{{ item.name }}</span>
              <UIcon
                name="i-lucide-arrow-up-right"
                class="ml-auto size-4 shrink-0 text-dimmed group-hover:text-primary motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
              />
            </span>
            <span v-if="item.description" class="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">{{
              item.description
            }}</span>
            <span class="mt-1.5 block truncate text-xs text-dimmed">{{ hostname(item.url) }}</span>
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

<style scoped>
/* 四边的小圆孔呼应页头的信封。 */
.stamp {
  background: color-mix(in srgb, var(--stamp) 15%, var(--ly-card-bg));
  mask:
    radial-gradient(circle, transparent 2px, black 2.5px) -4px -4px / 8px 8px,
    linear-gradient(black, black) center / calc(100% - 6px) calc(100% - 6px) no-repeat;
}
</style>
