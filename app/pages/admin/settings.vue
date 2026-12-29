<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { updateSiteApi, uploadDirectApi, useSettingsApi } from '~/api';
import type { SiteSettings } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '站点设置' });

const { data, refresh } = await useSettingsApi();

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
  icpUrl: 'https://beian.miit.gov.cn/',
  icpIcon: '',
  uploadPrefix: 'uploads',
  startDate: '',
  globalJs: '',
  globalCss: '',
  articleTypewriter: false,
  typewriterSpeed: 600,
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
const icpIconInput = ref<HTMLInputElement>();
const uploading = ref<'logo' | 'favicon' | 'banner' | 'icpIcon' | null>(null);

async function upload(type: 'logo' | 'favicon' | 'banner' | 'icpIcon', event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = type;
  try {
    const payload = new FormData();
    payload.append('file', file);
    // 背景图单独用途：服务端会裁成 2560×1440，保证 OG 分享图尺寸可准确声明
    payload.append('purpose', type === 'banner' ? 'banner' : 'site');
    const result = await uploadDirectApi(payload);
    form[type] = result.file.url;
    ElMessage.success(result.file.duplicated ? '文件已存在，秒传成功' : '上传成功');
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = null;
    if (type === 'logo' && logoInput.value) logoInput.value.value = '';
    if (type === 'favicon' && faviconInput.value) faviconInput.value.value = '';
    if (type === 'banner' && bannerInput.value) bannerInput.value.value = '';
    if (type === 'icpIcon' && icpIconInput.value) icpIconInput.value.value = '';
  }
}

async function save(): Promise<void> {
  const icpUrl = form.icpUrl.trim();
  if (icpUrl && !/^https?:\/\/\S+$/i.test(icpUrl)) {
    ElMessage.warning('备案跳转地址必须以 http:// 或 https:// 开头且不含空格，留空则不跳转');
    return;
  }
  const prefix = form.uploadPrefix.trim().toLowerCase();
  if (prefix && !/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(prefix)) {
    ElMessage.warning('静态资源前缀只能使用小写字母、数字与连字符（1-32 位，首尾非连字符）');
    return;
  }
  if (['api', 'admin', 'auth', '_nuxt', '_ipx', 'demo', 'public', 'assets'].includes(prefix)) {
    ElMessage.warning('该前缀与系统路径冲突，请换一个');
    return;
  }
  saving.value = true;
  try {
    await updateSiteApi(form);
    ElMessage.success('已保存，刷新前台即可看到效果');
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
            <ElFormItem label="静态资源前缀">
              <ElInput v-model="form.uploadPrefix" maxlength="32" placeholder="默认 uploads" />
              <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">
                图片与附件的访问路径前缀，默认 uploads；修改保存后会自动同步数据库里的历史链接，旧的 /uploads/
                地址仍可访问
              </p>
            </ElFormItem>
            <ElFormItem label="备案信息">
              <ElInput v-model="form.icp" maxlength="80" placeholder="例如：京ICP备xxxxxxxx号" />
              <ElInput
                v-model="form.icpUrl"
                maxlength="300"
                placeholder="备案号点击跳转地址，默认 https://beian.miit.gov.cn/"
                class="mt-3!"
              />
              <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">留空则备案号不跳转</p>
              <div class="mt-3 flex items-center gap-3">
                <div
                  class="flex h-10 w-14 items-center justify-center overflow-hidden rounded-lg bg-(--el-fill-color-lighter)"
                >
                  <img v-if="form.icpIcon" :src="form.icpIcon" alt="备案图标" class="h-full w-full object-contain" />
                  <UIcon v-else name="i-lucide-shield" class="h-4 w-4 text-(--el-text-color-placeholder)" />
                </div>
                <ElButton :loading="uploading === 'icpIcon'" @click="icpIconInput?.click()">上传图标</ElButton>
                <ElButton v-if="form.icpIcon" text class="text-red-500!" @click="form.icpIcon = ''">移除</ElButton>
                <span class="text-[12px] text-(--el-text-color-placeholder)">备案号旁悬挂的图标，自行上传</span>
              </div>
              <ElInput v-model="form.icpIcon" size="small" placeholder="/beian-icon.png" class="mt-3!" />
              <input
                ref="icpIconInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="upload('icpIcon', $event)"
              />
            </ElFormItem>
            <ElFormItem label="Logo">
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
            </ElFormItem>
            <ElFormItem label="Favicon">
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
            </ElFormItem>
            <ElFormItem label="打字机效果">
              <div class="flex flex-wrap items-center gap-3">
                <ElSwitch v-model="form.articleTypewriter" />
                <div class="flex items-center gap-1.5">
                  <ElInputNumber
                    v-model="form.typewriterSpeed"
                    size="small"
                    :min="100"
                    :max="3000"
                    :step="50"
                    :disabled="!form.articleTypewriter"
                    controls-position="right"
                    class="w-28!"
                  />
                  <span class="text-[12px] text-(--el-text-color-placeholder)">字/秒</span>
                </div>
                <span class="text-[12px] leading-relaxed text-(--el-text-color-placeholder)">
                  正文逐字输出、图片依次淡入；关闭则直接完整展示
                </span>
              </div>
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
            <li>站点名称、Logo、Favicon：导航栏、页脚、后台侧栏标题、浏览器标签</li>
            <li>关键词与描述：所有页面的 SEO 默认值</li>
            <li>全局样式与脚本：前台每个页面都会注入</li>
            <li>打字机效果：仅影响文章详情页正文的呈现方式</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
