<script setup lang="ts">
const { data } = await useSiteContext();

useSeoMeta({
  title: '全部文章',
  description: '按发布时间浏览全部文章',
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <div class="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        <SidebarPanel
          class="hidden lg:sticky lg:top-20 lg:block lg:self-start"
          :categories="data?.categories"
          :tags="data?.tags"
          :stats="data?.stats"
        />
        <ArticleList searchable title="全部文章" description="按发布时间倒序排列" :page-size="8" />
      </div>
    </UContainer>
  </div>
</template>
