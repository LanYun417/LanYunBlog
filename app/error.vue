<script setup lang="ts">
/**
 * 全局错误页（404 等）：阻止索引、给友好文案与外链，SEO 上比 Nuxt 默认错误页好。
 * clearError 重新挂载当前路由（Nuxt 约定）。
 */
const props = defineProps<{ error: { statusCode?: number; message?: string } | null }>();

const abs = useSeoUrl();

const isNotFound = computed(() => !props.error || props.error.statusCode === 404);

usePageSeo({
  title: isNotFound.value ? '页面不存在' : '服务器开小差了',
  description: isNotFound.value
    ? '你要找的页面不存在或已被移动，可以返回首页或逛逛分类。'
    : '服务器暂时出了点问题，稍后再试，或返回首页浏览文章。',
  path: '/404',
  titleSuffix: false,
});

useRobotsRule?.('noindex, nofollow');

const links = [
  { label: '返回首页', to: '/', icon: 'i-lucide-home' },
  { label: '浏览分类', to: '/categories', icon: 'i-lucide-folder-tree' },
  { label: '看看相册', to: '/albums', icon: 'i-lucide-images' },
];

const breadcrumb = breadcrumbJsonLd(abs, [
  { name: '首页', path: '/' },
  { name: isNotFound.value ? '页面不存在' : '错误', path: '/404' },
]);

useSchemaOrg(computed(() => [breadcrumb]));
</script>

<template>
  <div class="flex min-h-[70vh] items-center justify-center px-4 py-16">
    <div class="w-full max-w-md text-center">
      <p class="text-[64px] font-bold leading-none text-(--el-text-color-placeholder)">
        {{ error?.statusCode ?? 404 }}
      </p>
      <h1 class="mt-4 text-[20px] font-semibold text-(--el-text-color-primary)">
        {{ isNotFound ? '页面不存在' : '服务器开小差了' }}
      </h1>
      <p class="mt-2 text-[13px] text-(--el-text-color-secondary)">
        {{ error?.message || (isNotFound ? '你要找的页面不存在或已被移动。' : '稍后再试，或返回首页。') }}
      </p>
      <div class="mt-8 flex flex-wrap items-center justify-center gap-2">
        <NuxtLink v-for="item in links" :key="item.to" :to="item.to">
          <ElButton variant="default">
            <ElIcon><UIcon :name="item.icon" class="mr-1 h-4 w-4" /></ElIcon>
            {{ item.label }}
          </ElButton>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
