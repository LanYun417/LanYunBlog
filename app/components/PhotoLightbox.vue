<script setup lang="ts">
const props = defineProps<{ images: { src: string; alt: string }[] }>();
const index = defineModel<number>({ required: true });
const current = computed(() => props.images[index.value]);

function move(step: number): void {
  if (props.images[index.value + step]) index.value += step;
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (!current.value) return;
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
});
</script>

<template>
  <UModal
    :open="!!current"
    title="图片预览"
    :ui="{
      content: 'w-fit max-w-[96vw] bg-transparent shadow-none ring-0',
      overlay: 'bg-[#030b18]/90 backdrop-blur-sm',
    }"
    @update:open="!$event && (index = -1)"
  >
    <template #content>
      <div
        class="relative flex min-h-0 min-w-[min(80vw,22rem)] flex-col items-center gap-4 p-2 text-white"
        @click.self="index = -1"
      >
        <img
          :src="current?.src"
          :alt="current?.alt"
          class="min-h-0 max-h-[72dvh] max-w-[90vw] rounded-xl object-contain"
        />
        <button
          type="button"
          aria-label="关闭预览"
          class="absolute top-4 right-4 grid size-10 cursor-pointer place-items-center rounded-full bg-black/55 hover:bg-black/80"
          @click="index = -1"
        >
          <UIcon name="i-lucide-x" class="size-5" />
        </button>
        <div class="flex w-full max-w-[88vw] shrink-0 items-center justify-between gap-5">
          <button
            type="button"
            class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
            aria-label="上一张"
            :disabled="index <= 0"
            @click="move(-1)"
          >
            <UIcon name="i-lucide-chevron-left" class="size-5" />
          </button>
          <div class="min-w-0 text-center" aria-live="polite">
            <p class="truncate text-sm">{{ current?.alt }}</p>
            <p class="mt-1 text-xs text-white/75 tabular-nums">{{ index + 1 }} / {{ images.length }}</p>
          </div>
          <button
            type="button"
            class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
            aria-label="下一张"
            :disabled="index >= images.length - 1"
            @click="move(1)"
          >
            <UIcon name="i-lucide-chevron-right" class="size-5" />
          </button>
        </div>
      </div>
    </template>
  </UModal>
</template>
