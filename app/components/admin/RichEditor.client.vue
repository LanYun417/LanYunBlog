<script setup lang="ts">
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import type { Editor } from '@tiptap/vue-3';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
  }>(),
  { placeholder: '从这里开始写作，输入 / 唤起命令…' },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

/** 双向绑定：UEditor 内部维护编辑器实例，这里只做值与事件的转发 */
const content = computed({
  get: () => props.modelValue,
  set: (value: string) => emit('update:modelValue', value),
});

const extensions = [
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Highlight,
  TaskList,
  TaskItem.configure({ nested: true }),
];

const toolbarItems = [
  [
    { kind: 'undo', icon: 'i-lucide-undo-2', tooltip: { text: '撤销' } },
    { kind: 'redo', icon: 'i-lucide-redo-2', tooltip: { text: '重做' } },
  ],
  [
    { kind: 'heading', level: 1, icon: 'i-lucide-heading-1', tooltip: { text: '一级标题' } },
    { kind: 'heading', level: 2, icon: 'i-lucide-heading-2', tooltip: { text: '二级标题' } },
    { kind: 'heading', level: 3, icon: 'i-lucide-heading-3', tooltip: { text: '三级标题' } },
  ],
  [
    { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', tooltip: { text: '加粗' } },
    { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', tooltip: { text: '斜体' } },
    { kind: 'mark', mark: 'underline', icon: 'i-lucide-underline', tooltip: { text: '下划线' } },
    { kind: 'mark', mark: 'strike', icon: 'i-lucide-strikethrough', tooltip: { text: '删除线' } },
    { kind: 'mark', mark: 'code', icon: 'i-lucide-code', tooltip: { text: '行内代码' } },
    { kind: 'mark', mark: 'highlight', icon: 'i-lucide-highlighter', tooltip: { text: '高亮' } },
  ],
  [
    { kind: 'bulletList', icon: 'i-lucide-list', tooltip: { text: '无序列表' } },
    { kind: 'orderedList', icon: 'i-lucide-list-ordered', tooltip: { text: '有序列表' } },
    { kind: 'taskList', icon: 'i-lucide-list-checks', tooltip: { text: '任务列表' } },
    { kind: 'blockquote', icon: 'i-lucide-quote', tooltip: { text: '引用' } },
    { kind: 'codeBlock', icon: 'i-lucide-square-code', tooltip: { text: '代码块' } },
    { kind: 'horizontalRule', icon: 'i-lucide-minus', tooltip: { text: '分割线' } },
  ],
  [
    { kind: 'textAlign', align: 'left', icon: 'i-lucide-align-left', tooltip: { text: '左对齐' } },
    { kind: 'textAlign', align: 'center', icon: 'i-lucide-align-center', tooltip: { text: '居中' } },
    { kind: 'textAlign', align: 'right', icon: 'i-lucide-align-right', tooltip: { text: '右对齐' } },
    { kind: 'textAlign', align: 'justify', icon: 'i-lucide-align-justify', tooltip: { text: '两端对齐' } },
  ],
  [
    { kind: 'link', icon: 'i-lucide-link', tooltip: { text: '链接' } },
    { kind: 'image', icon: 'i-lucide-image', tooltip: { text: '插入图片' } },
    { kind: 'clearFormatting', icon: 'i-lucide-eraser', tooltip: { text: '清除格式' } },
  ],
];

/** 选中文字时浮出的小工具条，只放高频动作 */
const bubbleItems = [
  { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', tooltip: { text: '加粗' } },
  { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', tooltip: { text: '斜体' } },
  { kind: 'mark', mark: 'underline', icon: 'i-lucide-underline', tooltip: { text: '下划线' } },
  { kind: 'mark', mark: 'strike', icon: 'i-lucide-strikethrough', tooltip: { text: '删除线' } },
  { kind: 'link', icon: 'i-lucide-link', tooltip: { text: '链接' } },
];

const suggestionItems = [
  { kind: 'heading', level: 1, label: '一级标题', icon: 'i-lucide-heading-1' },
  { kind: 'heading', level: 2, label: '二级标题', icon: 'i-lucide-heading-2' },
  { kind: 'heading', level: 3, label: '三级标题', icon: 'i-lucide-heading-3' },
  { kind: 'paragraph', label: '正文段落', icon: 'i-lucide-pilcrow' },
  { kind: 'bulletList', label: '无序列表', icon: 'i-lucide-list' },
  { kind: 'orderedList', label: '有序列表', icon: 'i-lucide-list-ordered' },
  { kind: 'taskList', label: '任务列表', icon: 'i-lucide-list-checks' },
  { kind: 'blockquote', label: '引用', icon: 'i-lucide-quote' },
  { kind: 'codeBlock', label: '代码块', icon: 'i-lucide-square-code' },
  { kind: 'horizontalRule', label: '分割线', icon: 'i-lucide-minus' },
];

const fileInput = ref<HTMLInputElement>();
const uploading = ref(false);
const fullscreen = ref(false);
const pendingEditor = shallowRef<Editor | null>(null);

/**
 * 覆写工具栏的图片动作：默认实现是弹窗问 URL，
 * 后台需要走本地上传，所以改为唤起文件选择，上传成功后再插入。
 */
const handlers = {
  image: {
    canExecute: () => true,
    isDisabled: () => false,
    isActive: () => false,
    execute: (editor: Editor) => {
      pendingEditor.value = editor;
      fileInput.value?.click();
      return editor.chain();
    },
  },
};

async function onFileChange(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || !pendingEditor.value) return;

  uploading.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'content');
    const result = await $fetch<{ file: { url: string; duplicated?: boolean } }>('/api/admin/upload', {
      method: 'POST',
      body: payload,
    });
    const alt = file.name.replace(/"/g, '&quot;');
    pendingEditor.value.commands.insertContent(`<img src="${result.file.url}" alt="${alt}" />`);
    ElMessage.success(result.file.duplicated ? '图片已存在，秒传成功' : '图片上传成功');
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '图片上传失败');
  } finally {
    uploading.value = false;
    if (fileInput.value) fileInput.value.value = '';
  }
}

/** 字数统计：去掉标签与空白后按字符计 */
const charCount = computed(() => props.modelValue.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length);

const editorUi = computed(() => ({
  root: fullscreen.value ? 'flex h-full flex-col' : 'flex flex-col',
  content: fullscreen.value ? 'min-h-0 flex-1 overflow-auto' : 'max-h-[560px] min-h-[420px] overflow-auto',
  base: 'px-5 py-5 sm:px-6',
}));
</script>

<template>
  <div
    class="overflow-hidden rounded-xl border border-(--el-border-color-light) bg-white"
    :class="fullscreen ? 'fixed inset-0 z-60 flex flex-col rounded-none border-0' : ''"
  >
    <UEditor
      v-model="content"
      :extensions="extensions"
      :placeholder="placeholder"
      :handlers="handlers"
      :ui="editorUi"
      class="min-h-0 flex-1"
    >
      <template #default="{ editor }">
        <div
          class="flex flex-wrap items-center gap-1 border-b border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/70 px-2 py-1.5"
        >
          <UEditorToolbar :editor="editor" :items="toolbarItems" layout="fixed" />

          <div class="ml-auto flex items-center gap-2 pr-1">
            <span v-if="uploading" class="text-[12px] text-(--el-text-color-placeholder)">图片上传中…</span>
            <UTooltip :text="fullscreen ? '退出全屏' : '全屏编辑'">
              <UButton
                :icon="fullscreen ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'"
                color="neutral"
                variant="ghost"
                size="sm"
                class="icon-action rounded-md"
                :aria-label="fullscreen ? '退出全屏' : '全屏编辑'"
                @click="fullscreen = !fullscreen"
              />
            </UTooltip>
          </div>
        </div>

        <UEditorToolbar :editor="editor" :items="bubbleItems" layout="bubble" />
        <UEditorDragHandle :editor="editor" />
        <UEditorSuggestionMenu :editor="editor" :items="suggestionItems" />
      </template>
    </UEditor>

    <div
      class="flex flex-wrap items-center justify-between gap-2 border-t border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/60 px-4 py-2 text-[12px] text-(--el-text-color-placeholder)"
    >
      <span class="inline-flex items-center gap-1.5">
        <UIcon name="i-lucide-pilcrow" class="h-3.5 w-3.5" />{{ charCount }} 字
      </span>
      <span class="inline-flex items-center gap-1.5">
        <UIcon name="i-lucide-keyboard" class="h-3.5 w-3.5" />
        输入 / 唤起命令，选中文字可用浮动工具条
      </span>
    </div>

    <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onFileChange" />
  </div>
</template>
