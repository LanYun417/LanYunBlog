<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary; eager?: boolean; scale?: number }>();
const failed = ref(false);
watch(
  () => props.article.cover,
  () => {
    failed.value = false;
  },
);

/** 列表封面走缩略图参数（?scale=），详情页等大图场景传 scale=1 或更高取原图 */
const src = computed(() => {
  if (!props.article.cover || failed.value) return '/illustrations/coast.svg';
  const scale = props.scale ?? 0.5;
  return scale >= 1 ? props.article.cover : thumbUrl(props.article.cover, scale);
});
</script>

<template>
  <img
    :src="src"
    alt=""
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    class="pointer-events-none absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.045]"
    @error="failed = true"
  />
</template>
