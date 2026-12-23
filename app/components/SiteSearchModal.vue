<script setup lang="ts">
/**
 * 弹窗式搜索（客户端）。
 * 独立成组件：顶栏（SiteHeader）只通过 v-model:open 驱动，
 * 避免在头部组件的模板根上直接挂 Modal 引发的交互异常。
 */
const open = defineModel<boolean>('open', { default: false });

const router = useRouter();
const keyword = ref('');

/** 打开时若落入快捷键字符（/ 唤起被输入框抢焦点），清掉避免误搜 */
watch(open, (value) => {
  if (value && keyword.value === '/') keyword.value = '';
});

function submitSearch(): void {
  const q = keyword.value.trim();
  if (!q) return;
  router.push({ path: '/', query: { q } });
  keyword.value = '';
  open.value = false;
}
</script>

<template>
  <UModal
    :open="open"
    :ui="{ content: 'w-[min(92vw,520px)] max-w-none', overlay: 'bg-black/45 backdrop-blur-sm' }"
    @update:open="open = $event"
  >
    <template #content>
      <form class="w-full p-5" @submit.prevent="submitSearch">
        <p class="mb-3 flex items-center gap-2 text-[15px] font-semibold text-highlighted">
          <UIcon name="i-lucide-search" class="h-4.5 w-4.5 text-primary" />
          搜索文章
        </p>
        <UInput
          v-model="keyword"
          icon="i-lucide-search"
          placeholder="搜索文章标题或摘要……"
          size="lg"
          clearable
          autofocus
          @keydown.esc="open = false"
        />
        <div class="mt-3 flex items-center justify-between gap-3">
          <p class="text-[12px] text-dimmed">
            <template v-if="keyword.trim()"> 回车确认搜索 </template>
            <template v-else> 输入关键词后回车确认 · Esc 关闭 </template>
          </p>
          <div class="flex shrink-0 items-center gap-2">
            <UButton variant="ghost" color="neutral" label="取消" @click="open = false" />
            <UButton type="submit" label="搜索" icon="i-lucide-arrow-right" :disabled="!keyword.trim()" />
          </div>
        </div>
      </form>
    </template>
  </UModal>
</template>
