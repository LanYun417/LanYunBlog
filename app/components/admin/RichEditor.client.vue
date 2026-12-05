<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
  }>(),
  { placeholder: '从这里开始写作…' },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const editor = useEditor({
  content: props.modelValue,
  extensions: [
    StarterKit.configure({ heading: { levels: [2, 3] } }),
    Image.configure({ inline: false, allowBase64: false }),
    Placeholder.configure({ placeholder: props.placeholder }),
  ],
  editorProps: {
    attributes: { class: 'article-body focus:outline-none' },
  },
  onUpdate: ({ editor: instance }) => {
    emit('update:modelValue', instance.getHTML());
  },
});

/** 外部（如加载已有文章）替换内容时才同步，避免输入回环 */
watch(
  () => props.modelValue,
  (value) => {
    if (!editor.value) return;
    if (value !== editor.value.getHTML()) {
      editor.value.commands.setContent(value || '', { emitUpdate: false });
    }
  },
);

onBeforeUnmount(() => editor.value?.destroy());

const imageInput = ref<HTMLInputElement>();
const uploading = ref(false);

function pickImage(): void {
  imageInput.value?.click();
}

async function uploadImage(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || !editor.value) return;

  uploading.value = true;
  try {
    const form = new FormData();
    form.append('file', file);
    const result = await $fetch<{ file: { url: string } }>('/api/admin/upload', { method: 'POST', body: form });
    editor.value.chain().focus().setImage({ src: result.file.url, alt: file.name }).run();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '图片上传失败');
  } finally {
    uploading.value = false;
    if (imageInput.value) imageInput.value.value = '';
  }
}

function setLink(): void {
  if (!editor.value) return;
  const previous = editor.value.getAttributes('link').href as string | undefined;
  const url = window.prompt('请输入链接地址（留空则移除链接）', previous ?? 'https://');
  if (url === null) return;
  if (!url.trim()) {
    editor.value.chain().focus().unsetLink().run();
    return;
  }
  editor.value.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
}

/** 字数统计：去掉标签与空白后按字符计，随输入实时更新 */
const charCount = computed(() => props.modelValue.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length);

interface Tool {
  icon: string;
  label: string;
  action: () => void;
  active?: () => boolean;
}

const tools = computed<Tool[]>(() => {
  const instance = editor.value;
  if (!instance) return [];
  return [
    {
      icon: 'i-lucide-bold',
      label: '加粗',
      action: () => instance.chain().focus().toggleBold().run(),
      active: () => instance.isActive('bold'),
    },
    {
      icon: 'i-lucide-italic',
      label: '斜体',
      action: () => instance.chain().focus().toggleItalic().run(),
      active: () => instance.isActive('italic'),
    },
    {
      icon: 'i-lucide-strikethrough',
      label: '删除线',
      action: () => instance.chain().focus().toggleStrike().run(),
      active: () => instance.isActive('strike'),
    },
    {
      icon: 'i-lucide-code',
      label: '行内代码',
      action: () => instance.chain().focus().toggleCode().run(),
      active: () => instance.isActive('code'),
    },
    {
      icon: 'i-lucide-heading-2',
      label: '二级标题',
      action: () => instance.chain().focus().toggleHeading({ level: 2 }).run(),
      active: () => instance.isActive('heading', { level: 2 }),
    },
    {
      icon: 'i-lucide-heading-3',
      label: '三级标题',
      action: () => instance.chain().focus().toggleHeading({ level: 3 }).run(),
      active: () => instance.isActive('heading', { level: 3 }),
    },
    {
      icon: 'i-lucide-list',
      label: '无序列表',
      action: () => instance.chain().focus().toggleBulletList().run(),
      active: () => instance.isActive('bulletList'),
    },
    {
      icon: 'i-lucide-list-ordered',
      label: '有序列表',
      action: () => instance.chain().focus().toggleOrderedList().run(),
      active: () => instance.isActive('orderedList'),
    },
    {
      icon: 'i-lucide-quote',
      label: '引用',
      action: () => instance.chain().focus().toggleBlockquote().run(),
      active: () => instance.isActive('blockquote'),
    },
    {
      icon: 'i-lucide-square-code',
      label: '代码块',
      action: () => instance.chain().focus().toggleCodeBlock().run(),
      active: () => instance.isActive('codeBlock'),
    },
    { icon: 'i-lucide-link', label: '链接', action: setLink, active: () => instance.isActive('link') },
    { icon: 'i-lucide-image', label: '插入图片', action: pickImage },
    { icon: 'i-lucide-undo-2', label: '撤销', action: () => instance.chain().focus().undo().run() },
    { icon: 'i-lucide-redo-2', label: '重做', action: () => instance.chain().focus().redo().run() },
  ];
});
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div class="flex flex-wrap items-center gap-1 border-b border-slate-100 bg-slate-50/70 px-2 py-1.5">
      <ElTooltip v-for="tool in tools" :key="tool.label" :content="tool.label" placement="bottom" :show-after="400">
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-all duration-150 hover:bg-white hover:text-blue-600 active:scale-90"
          :class="tool.active?.() ? 'bg-white text-blue-600 shadow-sm ring-1 ring-blue-100' : ''"
          @click="tool.action()"
        >
          <UIcon :name="tool.icon" class="h-4 w-4" />
        </button>
      </ElTooltip>
      <span v-if="uploading" class="ml-2 text-[12px] text-slate-400">图片上传中…</span>
      <input ref="imageInput" type="file" accept="image/*" class="hidden" @change="uploadImage" />
    </div>

    <EditorContent :editor="editor" class="max-h-[560px] min-h-[420px] overflow-auto px-6 py-5" />

    <div
      class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-[12px] text-slate-400"
    >
      <span class="inline-flex items-center gap-1.5">
        <UIcon name="i-lucide-pilcrow" class="h-3.5 w-3.5" />{{ charCount }} 字
      </span>
      <span class="inline-flex items-center gap-1.5">
        <UIcon name="i-lucide-keyboard" class="h-3.5 w-3.5" />
        支持 Markdown 快捷输入：# 标题、&gt; 引用、- 列表
      </span>
    </div>
  </div>
</template>
