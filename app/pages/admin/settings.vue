<script setup lang="ts">
import type { AuthorSettings, SiteSettings } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '站点设置' });

const { data, refresh } = await useFetch<{ site: SiteSettings; author: AuthorSettings }>('/api/admin/settings');

const form = reactive<SiteSettings>({
  name: '',
  title: '',
  logo: '',
  banner: '',
  favicon: '',
  keywords: '',
  description: '',
  footerText: '',
  icp: '',
  startDate: '',
  globalJs: '',
  globalCss: '',
});

watch(
  () => data.value?.site,
  (site) => {
    if (site) Object.assign(form, site);
  },
  { immediate: true },
);

const saving = ref(false);
const logoInput = ref<HTMLInputElement>();
const faviconInput = ref<HTMLInputElement>();
const bannerInput = ref<HTMLInputElement>();
const uploading = ref<'logo' | 'favicon' | 'banner' | null>(null);

async function upload(type: 'logo' | 'favicon' | 'banner', event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = type;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'site');
    const result = await $fetch<{ file: { url: string; duplicated?: boolean } }>('/api/admin/upload', {
      method: 'POST',
      body: payload,
    });
    form[type] = result.file.url;
    ElMessage.success(result.file.duplicated ? '文件已存在，秒传成功' : '上传成功');
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = null;
    if (type === 'logo' && logoInput.value) logoInput.value.value = '';
    if (type === 'favicon' && faviconInput.value) faviconInput.value.value = '';
    if (type === 'banner' && bannerInput.value) bannerInput.value.value = '';
  }
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    await $fetch('/api/admin/settings', { method: 'PUT', body: { site: form } });
    ElMessage.success('已保存，刷新前台即可看到效果');
    void refresh();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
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
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">站点设置</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">站点名称、Logo、SEO 以及全局脚本样式</p>
      </div>
      <ElButton type="primary" :loading="saving" @click="save">保存</ElButton>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="space-y-4">
        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">基础信息</p>
          <ElForm label-width="88px">
            <ElFormItem label="站点名称">
              <ElInput v-model="form.name" maxlength="40" placeholder="展示在导航与页脚" />
            </ElFormItem>
            <ElFormItem label="站点标题">
              <ElInput v-model="form.title" maxlength="60" placeholder="浏览器标题栏默认值" />
            </ElFormItem>
            <ElFormItem label="上线日期">
              <ElDatePicker
                v-model="form.startDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="用于计算运行天数"
                class="w-full!"
              />
            </ElFormItem>
            <ElFormItem label="页脚文案">
              <ElInput v-model="form.footerText" maxlength="80" placeholder="例如：保留所有权利" />
            </ElFormItem>
            <ElFormItem label="备案信息">
              <ElInput v-model="form.icp" maxlength="80" placeholder="例如：京ICP备xxxxxxxx号" />
            </ElFormItem>
          </ElForm>
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">SEO</p>
          <ElForm label-width="88px">
            <ElFormItem label="关键词">
              <ElInput v-model="form.keywords" placeholder="用英文逗号分隔" />
            </ElFormItem>
            <ElFormItem label="站点描述">
              <ElInput v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit />
            </ElFormItem>
          </ElForm>
        </div>

        <div class="admin-card px-5 py-5">
          <div class="mb-4 flex items-center justify-between">
            <p class="text-[13.5px] font-medium text-(--el-text-color-primary)">全局代码</p>
            <ElTag type="warning" size="small" effect="plain">谨慎使用</ElTag>
          </div>
          <p class="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-700">
            这里的样式会注入到每个页面，脚本插入在 body 末尾。请只粘贴可信代码，例如统计工具、自定义字体。
          </p>
          <ElForm label-width="88px">
            <ElFormItem label="全局样式">
              <ElInput
                v-model="form.globalCss"
                type="textarea"
                :rows="5"
                placeholder="/* 自定义 CSS */"
                class="font-mono"
              />
            </ElFormItem>
            <ElFormItem label="全局脚本">
              <ElInput
                v-model="form.globalJs"
                type="textarea"
                :rows="5"
                placeholder="// 统计脚本等"
                class="font-mono"
              />
            </ElFormItem>
          </ElForm>
        </div>
      </div>

      <div class="space-y-4">
        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">Logo</p>
          <div class="flex items-center gap-3">
            <div
              class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-(--el-fill-color-lighter)"
            >
              <img v-if="form.logo" :src="form.logo" alt="logo" class="h-full w-full object-contain" />
              <UIcon v-else name="i-lucide-image" class="h-5 w-5 text-(--el-text-color-placeholder)" />
            </div>
            <ElButton :loading="uploading === 'logo'" @click="logoInput?.click()">上传</ElButton>
            <ElButton v-if="form.logo" text class="text-red-500!" @click="form.logo = ''">移除</ElButton>
          </div>
          <ElInput v-model="form.logo" size="small" placeholder="/logo.svg" class="mt-3!" />
          <input ref="logoInput" type="file" accept="image/*" class="hidden" @change="upload('logo', $event)" />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">Favicon</p>
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-(--el-fill-color-lighter)"
            >
              <img v-if="form.favicon" :src="form.favicon" alt="favicon" class="h-6 w-6 object-contain" />
              <UIcon v-else name="i-lucide-star" class="h-4 w-4 text-(--el-text-color-placeholder)" />
            </div>
            <ElButton :loading="uploading === 'favicon'" @click="faviconInput?.click()">上传</ElButton>
          </div>
          <ElInput v-model="form.favicon" size="small" placeholder="/favicon.ico" class="mt-3!" />
          <input
            ref="faviconInput"
            type="file"
            accept="image/*,.ico"
            class="hidden"
            @change="upload('favicon', $event)"
          />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">首页横幅背景</p>
          <div class="overflow-hidden rounded-lg border border-(--el-border-color-light) bg-(--el-fill-color-lighter)">
            <img v-if="form.banner" :src="form.banner" alt="横幅预览" class="h-24 w-full object-cover" />
            <div v-else class="flex h-24 items-center justify-center text-[12.5px] text-(--el-text-color-placeholder)">
              未设置，使用默认渐变
            </div>
          </div>
          <div class="mt-3 flex items-center gap-2">
            <ElButton :loading="uploading === 'banner'" @click="bannerInput?.click()">上传新背景</ElButton>
            <ElButton v-if="form.banner" text class="text-red-500!" @click="form.banner = ''">恢复默认</ElButton>
          </div>
          <ElInput v-model="form.banner" size="small" placeholder="/background.webp" class="mt-2!" />
          <input ref="bannerInput" type="file" accept="image/*" class="hidden" @change="upload('banner', $event)" />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-3 text-[13.5px] font-medium text-(--el-text-color-primary)">生效范围</p>
          <ul class="space-y-2 text-[12.5px] leading-relaxed text-(--el-text-color-secondary)">
            <li>站点名称与 Logo：导航栏、页脚、后台侧栏标题</li>
            <li>关键词与描述：所有页面的 SEO 默认值</li>
            <li>全局样式与脚本：前台每个页面都会注入</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
