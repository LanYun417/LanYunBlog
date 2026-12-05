<script setup lang="ts">
const { data } = await useSiteContext();
const site = computed(() => data.value?.site);

useSeoMeta({
  title: () => site.value?.title || site.value?.name || 'lyblog',
  description: () => site.value?.description || '一个使用 Nuxt 4 与 SQLite 构建的个人博客',
});
</script>

<template>
  <div>
    <HeroBanner :author="data?.author" :stats="data?.stats" :banner="data?.site.banner" />

    <div id="content" class="relative z-10 rounded-t-[28px] bg-[var(--ly-page-bg)] pb-20 pt-8">
      <UContainer>
        <div class="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
          <SidebarPanel
            class="hidden lg:sticky lg:top-20 lg:block lg:self-start"
            :categories="data?.categories"
            :tags="data?.tags"
            :stats="data?.stats"
          />

          <section>
            <div class="mb-4 flex items-center justify-between">
              <div>
                <h2 class="text-[20px] font-semibold tracking-tight text-highlighted">最新文章</h2>
                <p class="mt-1 text-[13px] text-muted">保持记录，保持输出</p>
              </div>
              <UButton
                to="/articles"
                variant="ghost"
                color="primary"
                trailing-icon="i-lucide-arrow-right"
                label="全部文章"
                size="sm"
              />
            </div>

            <ArticleList :show-header="false" :pagination="false" :page-size="6" />
          </section>
        </div>
      </UContainer>
    </div>
  </div>
</template>
