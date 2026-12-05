<script setup lang="ts">
const { data } = await useSiteContext();
const tags = computed(() => data.value?.tags ?? []);

useSeoMeta({ title: '文章标签', description: '按标签浏览文章' });
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">文章标签</h1>
        <p class="mt-1.5 text-[14px] text-muted">共 {{ tags.length }} 个标签</p>
      </header>

      <div class="flex flex-wrap gap-3">
        <NuxtLink v-for="tag in tags" :key="tag.id" :to="`/tags/${tag.slug}`">
          <span
            class="inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white px-4 py-2 text-[14px] text-muted transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:text-primary hover:shadow-sm dark:border-white/10 dark:bg-[var(--ly-card-bg)]"
          >
            <span class="h-2 w-2 rounded-full" :style="{ background: tag.color || '#2f7cf6' }" />
            {{ tag.name }}
            <span class="text-[12px] text-dimmed">{{ tag.articleCount }}</span>
          </span>
        </NuxtLink>
      </div>

      <UEmpty
        v-if="!tags.length"
        icon="i-lucide-tags"
        title="还没有标签"
        description="登录后台即可创建第一个标签。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-[var(--ly-card-bg)]"
      />
    </UContainer>
  </div>
</template>
