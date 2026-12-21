<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { updateAuthorApi, uploadDirectApi, useSettingsApi } from '~/api';
import type { AuthorSettings } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '关于我' });

const { data, refresh } = await useSettingsApi();

const form = reactive<AuthorSettings>({
  nickname: '',
  avatar: '',
  bio: '',
  email: '',
  wechat: '',
  github: '',
  twitter: '',
  weibo: '',
});

watch(
  () => data.value?.author,
  (author) => {
    if (author) Object.assign(form, JSON.parse(JSON.stringify(author)));
  },
  { immediate: true },
);

const saving = ref(false);
const avatarInput = ref<HTMLInputElement>();
const uploading = ref(false);

async function uploadAvatar(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'avatar');
    const result = await uploadDirectApi(payload);
    form.avatar = result.file.url;
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = false;
    if (avatarInput.value) avatarInput.value.value = '';
  }
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    await updateAuthorApi(form);
    ElMessage.success('已保存，前台立即生效');
    void refresh();
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '保存失败');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">关于我</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">
          这些信息会展示在首页 hero、侧栏与「关于」页面
        </p>
      </div>
      <ElButton type="primary" :loading="saving" @click="save">保存</ElButton>
    </div>

    <div class="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div class="admin-card px-5 py-5">
        <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">头像预览</p>
        <div class="flex flex-col items-center gap-3 rounded-xl bg-(--el-fill-color-lighter) px-4 py-8">
          <img
            v-if="form.avatar"
            :src="form.avatar"
            alt="头像"
            class="h-24 w-24 rounded-full object-cover ring-4 ring-white"
          />
          <div
            v-else
            class="flex h-24 w-24 items-center justify-center rounded-full bg-white text-[24px] text-(--el-text-color-placeholder)"
          >
            ?
          </div>
          <p class="text-[15px] font-medium text-(--el-text-color-primary)">{{ form.nickname || '未设置昵称' }}</p>
          <p class="text-[12.5px] text-(--el-text-color-placeholder)">{{ form.bio || '未设置签名' }}</p>
        </div>
        <ElButton class="mt-4! w-full!" :loading="uploading" @click="avatarInput?.click()">上传新头像</ElButton>
        <input ref="avatarInput" type="file" accept="image/*" class="hidden" @change="uploadAvatar" />
      </div>

      <div class="space-y-4">
        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">基本信息</p>
          <ElForm label-width="80px">
            <ElFormItem label="昵称">
              <ElInput v-model="form.nickname" maxlength="40" placeholder="展示在首页的名字" />
            </ElFormItem>
            <ElFormItem label="个签">
              <ElInput v-model="form.bio" maxlength="300" show-word-limit placeholder="一句话介绍自己" />
            </ElFormItem>
            <ElFormItem label="头像地址">
              <ElInput v-model="form.avatar" placeholder="也可直接填写图片 URL" maxlength="300" />
            </ElFormItem>
          </ElForm>
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">社交方式</p>
          <ElForm label-width="80px">
            <ElFormItem label="邮箱">
              <ElInput v-model="form.email" placeholder="hi@example.com" maxlength="120" />
            </ElFormItem>
            <ElFormItem label="微信">
              <ElInput v-model="form.wechat" placeholder="微信号，前台点击可复制" maxlength="60" />
            </ElFormItem>
            <ElFormItem label="GitHub">
              <ElInput v-model="form.github" placeholder="https://github.com/用户名" maxlength="300" />
            </ElFormItem>
            <ElFormItem label="微博">
              <ElInput v-model="form.weibo" placeholder="微博个人页地址" maxlength="300" />
            </ElFormItem>
            <ElFormItem label="X">
              <ElInput v-model="form.twitter" placeholder="https://x.com/用户名" maxlength="300" />
            </ElFormItem>
          </ElForm>
        </div>
      </div>
    </div>
  </div>
</template>
