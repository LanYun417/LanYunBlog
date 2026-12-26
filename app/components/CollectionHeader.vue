<script setup lang="ts">
defineProps<{
  illustration: 'archives' | 'categories' | 'links' | 'albums';
  title: string;
  description: string;
  detail?: string;
}>();

const tones = {
  archives: { background: 'bg-[#e7f2ff] dark:bg-[#182e49]', marker: '#7dc4ff' },
  categories: { background: 'bg-[#e3f6f4] dark:bg-[#153739]', marker: '#60d7bf' },
  links: { background: 'bg-[#eeedff] dark:bg-[#292946]', marker: '#b3a5ff' },
  albums: { background: 'bg-[#fff1e4] dark:bg-[#3c2b2c]', marker: '#ffb369' },
};
</script>

<template>
  <header class="relative isolate mb-5 flex min-h-32 flex-col justify-center px-5 sm:mb-7 sm:min-h-40 sm:px-8 lg:px-10">
    <div
      class="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-2xl"
      :class="tones[illustration].background"
    >
      <ArchiveLandscape v-if="illustration === 'archives'" />
      <img
        v-else
        :src="`/illustrations/${illustration}.svg`"
        alt=""
        class="art absolute right-0 top-1/2 h-auto max-w-none -translate-y-1/2 dark:brightness-80"
        :class="`${illustration}-art`"
      />
    </div>
    <div class="flex items-center gap-2.5 sm:gap-5">
      <h1
        class="relative isolate text-[22px] font-bold tracking-wide text-[#153969] min-[360px]:text-[26px] sm:text-[34px] dark:text-white"
      >
        {{ title }}
        <svg
          viewBox="0 0 120 10"
          preserveAspectRatio="none"
          aria-hidden="true"
          class="absolute inset-x-0 bottom-[8%] -z-10 h-2 w-full opacity-50 sm:h-3"
          :fill="tones[illustration].marker"
        >
          <path d="M1 4Q55 -1 119 1L115 7Q70 6 0 10Z" />
        </svg>
      </h1>
      <slot name="action" />
    </div>
    <p
      class="mt-2 flex items-center gap-3 text-[13px] font-medium text-[#395575] tabular-nums sm:mt-3 sm:text-[15px] dark:text-blue-100"
    >
      <span>{{ description }}</span>
      <template v-if="detail">
        <span aria-hidden="true" class="hidden h-3 w-px bg-current opacity-35 sm:block"></span>
        <span class="hidden sm:block">{{ detail }}</span>
      </template>
    </p>
  </header>
</template>

<style scoped>
.art {
  width: min(85%, 656px);
  mask-image: linear-gradient(to right, transparent, black 43%);
}
/* 平板上给友链申请按钮预留位置，避免与信封重叠。 */
@media (min-width: 640px) {
  .links-art {
    width: min(135% - 25rem, 656px);
  }
}
/* 各插画的主体位置不同，为手机上的标题和申请按钮分别留出空间。 */
@media (max-width: 639px) {
  .categories-art {
    width: clamp(304px, 150vw - 240px, 525px);
    mask-image: linear-gradient(to right, transparent 37%, black 48%);
  }
  .albums-art {
    right: -4vw;
    width: min(94vw, 525px);
    mask-image: linear-gradient(to right, transparent 28%, black 42%);
  }
  .links-art {
    right: clamp(-82px, 72px - 38vw, -48px);
    width: auto;
    height: clamp(70px, 58vw - 114px, 128px);
    mask-image: linear-gradient(to right, transparent 57%, black 64%);
  }
}
@media (max-width: 359px) {
  .categories-art {
    mask-image: linear-gradient(to right, transparent 57%, black 62%);
  }
}
</style>
