<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '写文章', group: '文章管理' });
</script>

<template>
  <AdminArticleForm />
</template>
