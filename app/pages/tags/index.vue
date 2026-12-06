<script setup lang="ts">
/*
 * 标签列表已合并进「分类与标签」页（/categories），
 * /tags 的 301 跳转在 nuxt.config 的 routeRules 中配置。
 * 本文件仅作兜底占位：routeRules 未命中（如开发期改动）时渲染空壳，
 * 不重复内容、不参与索引。
 */
definePageMeta({
  robots: 'noindex, nofollow',
});
</script>

<template>
  <div />
</template>
