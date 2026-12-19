<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { uploadDirectApi } from '~/api';
import { mapEditorItems } from '@nuxt/ui/utils/editor';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import type { Editor, JSONContent } from '@tiptap/vue-3';
import type { DropdownMenuItem } from '@nuxt/ui';
import { marked } from 'marked';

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
const parsingMarkdown = ref(false);

/**
 * 覆写工具栏的图片动作：默认实现是弹窗问 URL，
 * 后台需要走本地上传，所以改为唤起文件选择，上传成功后再插入。
 */
const editorHandlers = {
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

/**
 * 粘贴时若检测到 Markdown（以常见语法开头），用 marked 转为 HTML 再插入，
 * 避免粘贴原始 Markdown 导致渲染异常。
 */
const handlePaste = (event: ClipboardEvent, _slice: unknown): void => {
  const text = event.clipboardData?.getData('text/plain') ?? '';
  if (!text.trim()) return;

  // 简单启发式：以 #、-、*、>、```、数字. 开头，或包含链接/图片语法
  const looksLikeMarkdown = /^(#{1,6}\s|[-*+]\s|>\s|`{3,}|[0-9]+\.\s|\[.*\]\(.*\)|!\[.*\]\(.*\))/m.test(text);
  if (!looksLikeMarkdown) return;

  event.preventDefault();
  const html = marked.parse(text, { async: false }) as string;
  // 通过 UEditor 暴露的 editor 实例插入（需从注入的 handlers 拿到 editor）
  // 这里直接用 document.execCommand 兼容插入，避免依赖 Tiptap 内部 API
  document.execCommand('insertHTML', false, html);
};

/**
 * 字数统计：剥掉 HTML 标签与空白后按字符计（中文写作不计空格）。
 * 依赖 props.modelValue，输入时经 UEditor 的 update:modelValue 链式回传后自动重算。
 */
const charCount = computed(() => props.modelValue.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length);

/** AI 润色：选中文字替换选中区域；全文润色替换整篇 HTML（保留结构） */
const { generating: polishing, generate: aiGenerate } = useAiGenerate();

async function polishSelection(editor: Editor): Promise<void> {
  const { from, to } = editor.state.selection;
  const selected = editor.state.doc.textBetween(from, to, '\n');
  if (!selected.trim()) {
    ElMessage.warning('请先选中要润色的文字');
    return;
  }
  if (polishing.value) return;

  await aiGenerate(
    { type: 'polish', title: '', content: selected },
    (result) => {
      editor.chain().focus().insertContentAt({ from, to }, result).run();
    },
    '润色完成',
  );
}

async function polishArticle(editor: Editor): Promise<void> {
  if (!editor.getText().trim()) {
    ElMessage.warning('文章正文为空，无法润色');
    return;
  }
  if (polishing.value) return;

  await aiGenerate(
    { type: 'polish-article', title: '', content: editor.getHTML() },
    (result) => {
      editor.chain().focus().setContent(result).run();
    },
    '全文润色完成',
  );
}

async function parseMarkdown(editor: Editor): Promise<void> {
  const html = editor.getHTML();
  if (!html.trim()) {
    ElMessage.warning('编辑器为空，无需解析');
    return;
  }

  // 简单启发式：如果已经是 HTML 且没有 Markdown 特征，提示用户
  const looksLikeMarkdown = /^(#{1,6}\s|[-*+]\s|>\s|`{3,}|[0-9]+\.\s|\[.*\]\(.*\)|!\[.*\]\(.*\))/m.test(html);
  if (!looksLikeMarkdown && !html.includes('<')) {
    // 纯文本但无 Markdown 语法，可能是已解析过的内容
    if (!confirm('内容似乎不是 Markdown 格式，确定要尝试解析吗？')) return;
  }

  parsingMarkdown.value = true;
  try {
    const markdown = editor.getText(); // 获取纯文本（含 Markdown 语法）
    const parsedHtml = marked.parse(markdown, { async: false }) as string;
    editor.chain().focus().setContent(parsedHtml).run();
    ElMessage.success('Markdown 解析完成');
  } catch {
    ElMessage.error('解析失败');
  } finally {
    parsingMarkdown.value = false;
  }
}

/**
 * 拖拽把手的块操作菜单，对齐 Nuxt UI 官方 Editor 示例：
 * hover 每行出现「+ / ⋮⋮」两个按钮，grip 点击弹出
 * 转换 / 副本 / 剪贴板 / 上移 / 下移 / 删除。
 * 这些 kind（duplicate/moveUp/...）都是 UEditor 内置 handler，经
 * mapEditorItems 转成下拉菜单项（自动绑定 onSelect）。
 */
const selectedNode = ref<{ node: JSONContent; pos: number } | null>(null);

function dragHandleMenuItems(ed: Editor): DropdownMenuItem[][] {
  const pos = selectedNode.value?.pos;
  if (pos == null || pos < 0) return [];

  const typeLabel = selectedNode.value?.node?.type === 'heading' ? '标题' : '段落';

  return mapEditorItems(ed, [
    [
      { type: 'label', label: typeLabel },
      {
        label: '转换为',
        icon: 'i-lucide-repeat-2',
        children: [
          { kind: 'paragraph', label: '正文', icon: 'i-lucide-type' },
          { kind: 'heading', level: 1, label: '标题 1', icon: 'i-lucide-heading-1' },
          { kind: 'heading', level: 2, label: '标题 2', icon: 'i-lucide-heading-2' },
          { kind: 'heading', level: 3, label: '标题 3', icon: 'i-lucide-heading-3' },
          { kind: 'bulletList', label: '无序列表', icon: 'i-lucide-list' },
          { kind: 'orderedList', label: '有序列表', icon: 'i-lucide-list-ordered' },
          { kind: 'blockquote', label: '引用', icon: 'i-lucide-text-quote' },
          { kind: 'codeBlock', label: '代码块', icon: 'i-lucide-square-code' },
        ],
      },
      { kind: 'clearFormatting', pos, label: '清除格式', icon: 'i-lucide-rotate-ccw' },
    ],
    [
      { kind: 'duplicate', pos, label: '创建副本', icon: 'i-lucide-copy' },
      {
        label: '复制到剪贴板',
        icon: 'i-lucide-clipboard',
        onSelect: async () => {
          const node = ed.state.doc.nodeAt(pos);
          if (node) await navigator.clipboard.writeText(node.textContent);
        },
      },
    ],
    [
      { kind: 'moveUp', pos, label: '上移', icon: 'i-lucide-arrow-up' },
      { kind: 'moveDown', pos, label: '下移', icon: 'i-lucide-arrow-down' },
    ],
    [{ kind: 'delete', pos, label: '删除', icon: 'i-lucide-trash' }],
  ]) as DropdownMenuItem[][];
}

async function onFileChange(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || !pendingEditor.value) return;

  uploading.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'content');
    const result = await uploadDirectApi(payload);
    const alt = file.name.replace(/"/g, '&quot;');
    pendingEditor.value.commands.insertContent(`<img src="${result.file.url}" alt="${alt}" />`);
    ElMessage.success(result.file.duplicated ? '图片已存在，秒传成功' : '图片上传成功');
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '图片上传失败');
  } finally {
    uploading.value = false;
    if (fileInput.value) fileInput.value.value = '';
  }
}

const editorUi = computed(() => ({
  // relative 必须有：UEditorDragHandle 渲染的是 position:absolute 的容器，
  // 没有定位祖先时它的 offsetParent 会跑到页面级，把手会飞到编辑器外面（点不到/看不到）。
  // min-h-0 flex-1 从 UEditor 的 class 挪到这里：UEditor 会把 $attrs.class
  // spread 进 editorProps.attributes.class，把 ui.base 的 padding 类整个覆盖掉，
  // 导致 base 里的 px-* 永远不生效（把手因此一直贴边、+ 被裁）。
  root: `${fullscreen.value ? 'flex h-full flex-col' : 'flex flex-col'} relative min-h-0 flex-1`,
  // 默认高度给大一点：420px 在宽屏下显得局促，内容上下留白失衡
  content: fullscreen.value ? 'min-h-0 flex-1 overflow-auto' : 'max-h-160 min-h-120 overflow-auto',
  // 左右 padding 要给拖拽把手留空间：把手整体宽约 58px（两个 28px 按钮 + 间隔），
  // Floating UI 把它定位在内容块左侧外 8px，因此 padding ≥ 66px 才能让「+ / ⋮⋮」
  // 两个按钮都完整可见（内容区 overflow-auto 会把超出部分裁掉）。
  // 固定给到 80px（两个断点都写），不再依赖断点：后台浏览窗口的 CSS 宽度可能
  // 不足 sm(640px)，只写 sm:px-* 会退回主题默认的 sm:px-8(32px) 把「+」裁掉。
  base: 'px-20 py-6 sm:px-20',
}));
</script>

<template>
  <!--
    不要用 overflow-hidden：内容块拖拽把手（UEditorDragHandle）定位在每行左侧外 8px，
    会被 overflow 裁掉只剩一条可点区域（这就是「把手点不了」的原因）。
    圆角改由工具栏/底栏/编辑区各自的圆角承担。
  -->
  <div
    class="rounded-xl border border-(--el-border-color-light) bg-white dark:bg-(--el-bg-color)"
    :class="fullscreen ? 'fixed inset-0 z-50 flex flex-col rounded-none border-0' : ''"
  >
    <UEditor
      v-slot="{ editor, handlers }"
      v-model="content"
      :extensions="extensions"
      :placeholder="placeholder"
      :handlers="editorHandlers"
      :ui="editorUi"
      @paste="handlePaste"
    >
      <div
        class="flex flex-wrap items-center gap-1 rounded-t-xl border-b border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/70 px-2 py-1.5"
      >
        <UEditorToolbar :editor="editor" :items="toolbarItems" layout="fixed" />

        <div class="ml-auto flex items-center gap-2 pr-1">
          <span v-if="uploading" class="text-[12px] text-(--el-text-color-placeholder)">图片上传中…</span>
          <UTooltip text="全文润色（整篇文章，保留结构）">
            <UButton
              icon="i-lucide-file-pen-line"
              color="primary"
              variant="soft"
              size="sm"
              :loading="polishing"
              :disabled="polishing"
              aria-label="全文润色"
              @click="polishArticle(editor)"
            />
          </UTooltip>
          <UTooltip text="润色选中文字">
            <UButton
              icon="i-lucide-sparkles"
              color="primary"
              variant="soft"
              size="sm"
              :loading="polishing"
              :disabled="polishing"
              aria-label="润色选中文字"
              @click="polishSelection(editor)"
            />
          </UTooltip>
          <UTooltip text="解析 Markdown（将当前内容按 Markdown 转为富文本）">
            <UButton
              icon="i-lucide-file-text"
              color="primary"
              variant="soft"
              size="sm"
              :loading="parsingMarkdown"
              @click="parseMarkdown(editor)"
            />
          </UTooltip>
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
      <!-- 自定义 slot 对齐 Nuxt UI 官方示例：+ 在块后插入新段，grip 弹出块操作菜单；
           z-10 防止把手被编辑内容盖住 -->
      <!-- 本地 @nuxt/ui 4.13.1 的 onNodeChange 只 emit hover（nodeChange 声明了却没 emit），
           官方 demo 的 @node-change 在此版本拿不到值，必须用 @hover -->
      <!-- 4.13.1 主题的 hidden sm:flex 在产物里没有 sm:flex 规则（JS 拼 class，Tailwind 扫不到），
           display:none 会让把手彻底消失，必须用 flex! 强制覆盖 -->
      <UEditorDragHandle
        v-slot="{ ui, onClick }"
        :editor="editor"
        :ui="{ root: 'z-10 flex! gap-0.5' }"
        @hover="selectedNode = $event"
      >
        <UButton
          icon="i-lucide-plus"
          color="neutral"
          variant="ghost"
          size="sm"
          :class="ui.handle()"
          @click="
            (e: MouseEvent) => {
              e.stopPropagation();
              const selected = onClick();
              handlers.suggestion?.execute(editor, { pos: selected?.pos }).run();
            }
          "
        />
        <UDropdownMenu
          v-slot="{ open }"
          :modal="false"
          :items="dragHandleMenuItems(editor)"
          :content="{ side: 'left' }"
          :ui="{ content: 'w-48' }"
          @update:open="editor.chain().setMeta('lockDragHandle', $event).run()"
        >
          <UButton
            color="neutral"
            variant="ghost"
            active-variant="soft"
            size="sm"
            icon="i-lucide-grip-vertical"
            :active="open"
            :class="ui.handle()"
          />
        </UDropdownMenu>
      </UEditorDragHandle>
      <UEditorSuggestionMenu :editor="editor" :items="suggestionItems" />
    </UEditor>

    <div
      class="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/60 px-4 py-2 text-[12px] text-(--el-text-color-placeholder)"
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
