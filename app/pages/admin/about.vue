<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { updateAuthorApi, uploadDirectApi, useSettingsApi } from '~/api';
import type { AuthorSettings } from '#shared/types/blog';
import { resolveSocialOrder, type SOCIAL_KEYS } from '~/utils/social';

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
  socialOrder: '',
});

/** 社交方式排序编辑器：按 socialOrder 展开，未填的项也显示以便调整顺序 */
const socialOrderKeys = ref<string[]>(resolveSocialOrder(''));
const SOCIAL_LABELS: Record<string, string> = {
  email: '邮箱',
  wechat: '微信',
  github: 'GitHub',
  weibo: '微博',
  twitter: 'X',
};
const SOCIAL_PLACEHOLDERS: Record<string, string> = {
  email: 'hi@example.com',
  wechat: '微信号，前台点击可复制',
  github: 'https://github.com/用户名',
  weibo: '微博个人页地址',
  twitter: 'https://x.com/用户名',
};
type SocialKey = (typeof SOCIAL_KEYS)[number];
function socialValue(key: string): string {
  return form[key as SocialKey] ?? '';
}
function setSocialValue(key: string, value: string): void {
  (form as unknown as Record<string, string>)[key] = value;
}

watch(
  () => data.value?.author,
  (author) => {
    if (author) {
      Object.assign(form, JSON.parse(JSON.stringify(author)));
      socialOrderKeys.value = resolveSocialOrder(author.socialOrder);
    }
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

function moveSocial(index: number, delta: -1 | 1): void {
  const target = index + delta;
  const current = socialOrderKeys.value[index];
  const next = socialOrderKeys.value[target];
  if (!current || !next) return;
  socialOrderKeys.value[index] = next;
  socialOrderKeys.value[target] = current;
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    form.socialOrder = socialOrderKeys.value.join(',');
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
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p class="text-[13.5px] font-medium text-(--el-text-color-primary)">社交方式</p>
            <span class="text-[11.5px] text-(--el-text-color-placeholder)">
              用右侧箭头调整顺序，前台首页 / 侧栏 / 关于页按此顺序显示；留空的项不展示
            </span>
          </div>
          <div class="space-y-2">
            <div
              v-for="(key, index) in socialOrderKeys"
              :key="key"
              class="flex items-center gap-2 rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/40 px-2.5 py-2"
            >
              <span class="w-16 shrink-0 text-[12px] text-(--el-text-color-secondary)">{{ SOCIAL_LABELS[key] }}</span>
              <ElInput
                :model-value="socialValue(key)"
                size="small"
                class="min-w-0 flex-1"
                :placeholder="SOCIAL_PLACEHOLDERS[key]"
                :maxlength="key === 'email' ? 120 : key === 'wechat' ? 60 : 300"
                @update:model-value="setSocialValue(key, $event)"
              />
              <div class="flex shrink-0 items-center gap-0.5">
                <ElButton
                  text
                  size="small"
                  class="px-1!"
                  :disabled="index === 0"
                  aria-label="上移"
                  @click="moveSocial(index, -1)"
                >
                  <UIcon name="i-lucide-arrow-up" class="h-3.5 w-3.5" />
                </ElButton>
                <ElButton
                  text
                  size="small"
                  class="px-1!"
                  :disabled="index === socialOrderKeys.length - 1"
                  aria-label="下移"
                  @click="moveSocial(index, 1)"
                >
                  <UIcon name="i-lucide-arrow-down" class="h-3.5 w-3.5" />
                </ElButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
