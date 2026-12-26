<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary; eager?: boolean }>();
const failed = ref(false);
watch(
  () => props.article.cover,
  () => {
    failed.value = false;
  },
);
</script>

<template>
  <img
    :src="article.cover && !failed ? article.cover : '/illustrations/coast.svg'"
    alt=""
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    class="pointer-events-none absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.045]"
    @error="failed = true"
  />
</template>
