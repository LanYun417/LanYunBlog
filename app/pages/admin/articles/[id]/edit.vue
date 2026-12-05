<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '编辑文章', group: '文章管理' });

const route = useRoute();
const id = computed(() => Number(route.params.id));
</script>

<template>
  <AdminArticleForm :id="id" />
</template>
