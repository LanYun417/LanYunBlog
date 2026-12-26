<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false });
const router = useRouter();
const route = useRoute();
const keyword = ref('');
const { data } = await useSiteContext();
const tags = computed(() => data.value?.tags.slice(0, 5));

watch(open, (visible) => {
  if (visible) keyword.value = String(route.query.q ?? '');
});

async function submitSearch(): Promise<void> {
  const q = keyword.value.trim();
  if (!q) return;
  open.value = false;
  await router.push({ path: '/', query: { q } });
  // 同一路径只变更查询参数时 Nuxt 会保留滚动位置。
  window.scrollTo({ top: 0, behavior: 'instant' });
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="搜索文章"
    :ui="{
      content: 'max-w-lg rounded-2xl',
      overlay: 'bg-[#0c203b]/45 backdrop-blur-sm',
      header: 'min-h-0 border-0 pt-6 pb-1',
      body: 'pt-3 sm:pt-3',
    }"
  >
    <template #body>
      <form role="search" class="flex items-center gap-3" @submit.prevent="submitSearch">
        <UInput
          v-model="keyword"
          icon="i-lucide-search"
          placeholder="输入标题或摘要关键词"
          aria-label="搜索标题或摘要"
          size="xl"
          autofocus
          class="min-w-0 flex-1"
          :ui="{ base: 'rounded-xl' }"
        />
        <UButton type="submit" size="xl" label="搜索" class="rounded-xl px-5" :disabled="!keyword.trim()" />
      </form>
      <div v-if="tags?.length" class="mt-5 flex flex-wrap items-center gap-2">
        <span class="mr-1 text-sm text-muted">常用标签</span>
        <NuxtLink
          v-for="tag in tags"
          :key="tag.id"
          :to="`/tags/${tag.slug}`"
          class="rounded-lg bg-accented px-2.5 py-1.5 text-[13px] text-muted hover:text-primary"
          @click="open = false"
        >
          {{ tag.name }}
        </NuxtLink>
      </div>
    </template>
  </UModal>
</template>
