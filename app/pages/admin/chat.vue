<script setup lang="ts">
import {
  deleteChatConversationApi,
  getAiSettingsApi,
  getChatConversationApi,
  listChatConversationsApi,
  renameChatConversationApi,
  streamChatApi,
  uploadDirectApi,
  useSiteApi,
  type ChatAttachment,
  type ChatConversationSummary,
  type ChatStreamEvent,
  type ChatUsage,
} from '~/api';
import { errorMessage } from '~/utils/error';
import { isThinkingOffMode } from '#shared/utils/aiThinking';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: 'AI 对话', group: 'AI' });

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning: string;
  createdAt?: string;
  streaming?: boolean;
  error?: string;
  /** 用户消息携带的附件 */
  attachments?: ChatAttachment[];
  /** 发送时间（毫秒时间戳） */
  sentAt?: number;
  /** 回答完成时间（毫秒时间戳） */
  completedAt?: number;
  /** 本轮回答耗时（毫秒） */
  durationMs?: number;
  /** 本轮 token 用量 */
  usage?: ChatUsage;
}

const conversations = ref<ChatConversationSummary[]>([]);
const currentId = ref<number | null>(null);
const activeTitle = ref('新对话');
const modelLabel = ref('AI 助手');
const messages = ref<UiMessage[]>([]);
const summary = ref('');
const showSummary = ref(false);
const input = ref('');
const sending = ref(false);
const loadingConversations = ref(true);
const loadingMessages = ref(false);
const statusText = ref('');
const sidebarOpen = ref(false);
/** 深度思考开关：localStorage 记忆，刷新后保持；全局为关闭思考类方案时不支持开关（视为模型不支持思考） */
const THINKING_KEY = 'lyblog-chat-thinking';
const thinking = ref(false);
const thinkingSupported = ref(false);
/** 联网搜索开关：localStorage 记忆；未配置 LangSearch Key 时不显示 */
const SEARCH_KEY = 'lyblog-chat-websearch';
const webSearch = ref(true);
const searchSupported = ref(false);
/** 当前模型是否开启多模态（决定能否发送图片附件） */
const multimodal = ref(false);

function loadThinking(): void {
  try {
    thinking.value = localStorage.getItem(THINKING_KEY) === '1';
    webSearch.value = localStorage.getItem(SEARCH_KEY) !== '0';
  } catch {
    /* 隐私模式等不可用时保持默认值 */
  }
}

function toggleThinking(): void {
  thinking.value = !thinking.value;
  try {
    localStorage.setItem(THINKING_KEY, thinking.value ? '1' : '0');
  } catch {
    /* 存储不可用时仅本次生效 */
  }
}

function toggleSearch(): void {
  webSearch.value = !webSearch.value;
  try {
    localStorage.setItem(SEARCH_KEY, webSearch.value ? '1' : '0');
  } catch {
    /* 存储不可用时仅本次生效 */
  }
}

/** 待发送附件（先上传拿 URL，发送时随消息一并提交） */
const pendingAttachments = ref<ChatAttachment[]>([]);
const uploadingAttachment = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const MAX_ATTACHMENTS = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const FILE_EXTENSIONS =
  '.txt,.md,.csv,.json,.log,.yaml,.yml,.xml,.html,.css,.js,.ts,.vue,.py,.java,.go,.rs,.sql,.sh,.ini,.toml';
/** 文件选择器的 accept：多模态开启时才允许选图片 */
const fileAccept = computed(() => (multimodal.value ? `image/*,${FILE_EXTENSIONS}` : FILE_EXTENSIONS));

function removeAttachment(index: number): void {
  pendingAttachments.value.splice(index, 1);
}

async function onFilesSelected(event: Event): Promise<void> {
  const inputEl = event.target as HTMLInputElement;
  const files = Array.from(inputEl.files ?? []);
  inputEl.value = '';
  await addFiles(files);
}

/** 文件选择 / 粘贴 / 拖拽共用的校验与上传逻辑 */
async function addFiles(files: File[]): Promise<void> {
  if (!files.length) return;
  for (const file of files) {
    if (pendingAttachments.value.length >= MAX_ATTACHMENTS) {
      ElMessage.warning(`最多添加 ${MAX_ATTACHMENTS} 个附件`);
      break;
    }
    const isImage = file.type.startsWith('image/');
    if (isImage && !multimodal.value) {
      ElMessage.warning('当前模型未开启多模态，请先在「AI 助手」配置中开启');
      continue;
    }
    if (isImage && file.size > MAX_IMAGE_BYTES) {
      ElMessage.warning(`图片「${file.name}」超过 10MB 限制`);
      continue;
    }
    if (!isImage && file.size > MAX_FILE_BYTES) {
      ElMessage.warning(`文件「${file.name}」超过 2MB 限制`);
      continue;
    }
    uploadingAttachment.value = true;
    try {
      // 粘贴的截图常叫 image.png，换成带时间的名字，附件列表里好辨认
      const displayName =
        file.name === 'image.png' || file.name === 'image.jpg'
          ? `粘贴图片-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.${file.type.split('/')[1] || 'png'}`
          : file.name;
      const form = new FormData();
      form.append('file', file, displayName);
      form.append('purpose', 'content');
      const result = await uploadDirectApi(form);
      pendingAttachments.value.push({
        url: result.file.url,
        name: result.file.originalName || displayName,
        mime: result.file.mime || file.type,
        size: result.file.size ?? file.size,
      });
    } catch (error: unknown) {
      ElMessage.error(errorMessage(error, `上传「${file.name}」失败`));
    } finally {
      uploadingAttachment.value = false;
    }
  }
}

/** 粘贴：文本照常粘贴，只有剪贴板里带文件（如截图）时才接管上传 */
function onPaste(event: ClipboardEvent): void {
  const files = Array.from(event.clipboardData?.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
  if (!files.length) return;
  event.preventDefault();
  void addFiles(files);
}

/** 拖拽：只接管文件拖入，普通文本拖选不受影响 */
const dragOver = ref(false);
function onDragEnter(event: DragEvent): void {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  dragOver.value = true;
}
function onDragOver(event: DragEvent): void {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
}
function onDragLeave(event: DragEvent): void {
  if (
    event.currentTarget &&
    event.relatedTarget &&
    (event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)
  )
    return;
  dragOver.value = false;
}
function onDrop(event: DragEvent): void {
  event.preventDefault();
  dragOver.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (files.length) void addFiles(files);
}

const canSend = computed(
  () =>
    !sending.value &&
    !uploadingAttachment.value &&
    (input.value.trim().length > 0 || pendingAttachments.value.length > 0),
);
const messageListRef = ref<HTMLElement | null>(null);
const inputRef = ref<{ focus: () => void } | null>(null);
let controller: AbortController | null = null;
let localSeq = 0;
let contentResizeObserver: ResizeObserver | null = null;
/** 距底部小于该值视为「已在底部」，此时内容增长自动跟随，否则显示回到底部按钮 */
const BOTTOM_THRESHOLD = 160;
const atBottom = ref(true);
const showScrollBottom = ref(false);

/** 上下文（输入）上限：用于展示上下文占用比例 */
const contextLimit = ref(32768);
/** 作者头像：用户消息头像跟随「关于我」里的头像 */
const { data: siteData } = await useSiteApi();
const authorAvatar = computed(() => siteData.value?.author?.avatar || '');

const hasMessages = computed(() => messages.value.length > 0);

/** 最近一轮的上下文占用（token 数与百分比） */
const contextUsage = computed(() => {
  const last = [...messages.value].reverse().find((message) => message.usage?.promptTokens);
  if (!last?.usage) return null;
  // 统一使用当前配置的上限作分母，与每条回答的元信息保持一致
  const limit = contextLimit.value;
  return {
    tokens: last.usage.promptTokens,
    limit,
    percent: limit ? Math.min(100, Math.round((last.usage.promptTokens / limit) * 100)) : 0,
  };
});

/** token 数：过万折成 k */
function formatTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(Math.round(value));
}

/** 解析服务端时间（'YYYY-MM-DD HH:MM:SS'）为毫秒时间戳 */
function parseServerTime(value: string): number {
  if (!value) return 0;
  const timestamp = new Date(value.replace(' ', 'T')).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function formatTime(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  const now = new Date();
  const hm = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (date.toDateString() === now.toDateString()) return hm;
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD;
}

function syncScrollState(): void {
  const el = messageListRef.value;
  if (!el) return;
  atBottom.value = isNearBottom(el);
  showScrollBottom.value = el.scrollHeight > el.clientHeight + BOTTOM_THRESHOLD && !atBottom.value;
}

/**
 * 滚动到底部。force 用于切换会话/发送新消息，此时无视当前位置强制贴底。
 * 连续两帧执行：Markdown 渲染、代码高亮会延迟撑高容器，单帧可能仍停在半途。
 */
function scrollToBottom(force = false): void {
  void nextTick(() => {
    const apply = (): void => {
      const el = messageListRef.value;
      if (!el) return;
      if (force || isNearBottom(el)) el.scrollTop = el.scrollHeight;
      syncScrollState();
    };
    apply();
    requestAnimationFrame(apply);
  });
}

async function refreshConversations(): Promise<void> {
  try {
    conversations.value = await listChatConversationsApi();
  } catch {
    /* 列表刷新失败不打断当前对话 */
  }
}

async function selectConversation(item: ChatConversationSummary): Promise<void> {
  if (sending.value) {
    ElMessage.warning('正在生成回复，请先停止生成或稍候');
    return;
  }
  sidebarOpen.value = false;
  if (currentId.value === item.id && messages.value.length) return;
  loadingMessages.value = true;
  try {
    const result = await getChatConversationApi(item.id);
    currentId.value = result.conversation.id;
    activeTitle.value = result.conversation.title;
    summary.value = result.conversation.summary || '';
    showSummary.value = false;
    messages.value = result.messages.map((message) => ({
      id: `db-${message.id}`,
      role: message.role,
      content: message.content,
      reasoning: message.reasoning || '',
      attachments: message.attachments ?? [],
      createdAt: message.createdAt,
      sentAt: parseServerTime(message.createdAt),
      // 助手消息的落库时间即回答完成时间
      completedAt: message.role === 'assistant' ? parseServerTime(message.createdAt) : undefined,
      durationMs: message.durationMs || undefined,
      usage:
        message.promptTokens > 0
          ? {
              promptTokens: message.promptTokens,
              completionTokens: message.completionTokens,
              totalTokens: message.promptTokens + message.completionTokens,
              contextLimit: contextLimit.value,
              source: message.usageSource === 'estimated' ? 'estimated' : 'upstream',
            }
          : undefined,
    }));
    // 先结束 loading 让消息列表真正渲染，再滚到底部；否则滚动时容器几乎是空的
    loadingMessages.value = false;
    await nextTick();
    scrollToBottom(true);
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '加载对话失败');
    void refreshConversations();
  } finally {
    loadingMessages.value = false;
  }
}

function newChat(): void {
  if (sending.value) {
    ElMessage.warning('正在生成回复，请先停止生成');
    return;
  }
  currentId.value = null;
  activeTitle.value = '新对话';
  messages.value = [];
  summary.value = '';
  showSummary.value = false;
  input.value = '';
  statusText.value = '';
  pendingAttachments.value = [];
  sidebarOpen.value = false;
}

async function removeConversation(item: ChatConversationSummary): Promise<void> {
  if (sending.value && currentId.value === item.id) {
    ElMessage.warning('该对话正在生成回复，请先停止生成');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定删除对话「${item.title}」吗？删除后无法恢复。`, '删除对话', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  try {
    await deleteChatConversationApi(item.id);
    if (currentId.value === item.id) newChat();
    await refreshConversations();
    ElMessage.success('已删除');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '删除失败');
  }
}

function renameActiveConversation(): void {
  const active = conversations.value.find((item) => item.id === currentId.value);
  if (active) void renameConversation(active);
}

async function renameConversation(item: ChatConversationSummary): Promise<void> {
  let title: string | undefined;
  try {
    const result = await ElMessageBox.prompt('给对话起个名字', '重命名', {
      inputValue: item.title,
      inputValidator: (value: string) => {
        if (!value.trim()) return '名称不能为空';
        if (value.trim().length > 40) return '名称不能超过 40 个字符';
        return true;
      },
      confirmButtonText: '保存',
      cancelButtonText: '取消',
    });
    title = typeof result.value === 'string' ? result.value.trim() : '';
  } catch {
    return;
  }
  if (!title) {
    ElMessage.warning('名称不能为空');
    return;
  }
  if (title === item.title) return;
  try {
    await renameChatConversationApi(item.id, title);
    item.title = title;
    if (currentId.value === item.id) activeTitle.value = title;
    ElMessage.success('已重命名');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '重命名失败');
  }
}

function onInputKeydown(event: Event): void {
  const keyEvent = event as KeyboardEvent;
  if (keyEvent.key !== 'Enter' || keyEvent.shiftKey || keyEvent.isComposing) return;
  keyEvent.preventDefault();
  if (!sending.value) void sendMessage();
}

function stopGenerate(): void {
  controller?.abort();
}

async function sendMessage(): Promise<void> {
  const text = input.value.trim();
  const pending = pendingAttachments.value.map((item) => ({ ...item }));
  if ((!text && !pending.length) || sending.value || uploadingAttachment.value) return;

  input.value = '';
  pendingAttachments.value = [];
  const userMessage: UiMessage = {
    id: `u-${++localSeq}`,
    role: 'user',
    content: text,
    reasoning: '',
    attachments: pending,
    sentAt: Date.now(),
  };
  const assistantMessage: UiMessage = {
    id: `a-${++localSeq}`,
    role: 'assistant',
    content: '',
    reasoning: '',
    streaming: true,
  };
  messages.value.push(userMessage, assistantMessage);
  const assistant = messages.value[messages.value.length - 1] as UiMessage;

  sending.value = true;
  statusText.value = '';
  controller = new AbortController();
  scrollToBottom(true);

  const onEvent = (event: ChatStreamEvent): void => {
    switch (event.type) {
      case 'start':
        currentId.value = event.conversationId;
        if (event.title) activeTitle.value = event.title;
        if (event.userCreatedAt) userMessage.createdAt = event.userCreatedAt;
        break;
      case 'status':
        statusText.value = event.text || '';
        break;
      case 'compressed':
        summary.value = event.summary || '';
        break;
      case 'reasoning':
        assistant.reasoning += event.content;
        scrollToBottom();
        break;
      case 'content':
        statusText.value = '';
        assistant.content += event.content;
        scrollToBottom();
        break;
      case 'usage':
        assistant.usage = {
          promptTokens: event.promptTokens,
          completionTokens: event.completionTokens,
          totalTokens: event.totalTokens,
          // 记录当前生效的设置值；显示时由 contextLimit 统一覆盖，避免同对话出现多个分母
          contextLimit: contextLimit.value,
          source: event.source,
        };
        break;
      case 'done':
        assistant.content = event.content;
        assistant.reasoning = event.reasoning || assistant.reasoning;
        assistant.createdAt = event.createdAt;
        assistant.streaming = false;
        assistant.completedAt = Date.now();
        if (event.durationMs) assistant.durationMs = event.durationMs;
        if (event.title) activeTitle.value = event.title;
        statusText.value = '';
        scrollToBottom();
        break;
      case 'error':
        assistant.streaming = false;
        assistant.error = event.message || 'AI 对话失败';
        statusText.value = '';
        ElMessage.error(event.message || 'AI 对话失败');
        break;
      case 'aborted':
        assistant.streaming = false;
        assistant.createdAt = event.createdAt;
        statusText.value = '';
        if (!assistant.content && !assistant.reasoning) assistant.error = '已停止生成';
        break;
    }
  };

  try {
    await streamChatApi(
      {
        conversationId: currentId.value ?? undefined,
        content: text,
        thinking: thinkingSupported.value && thinking.value,
        webSearch: searchSupported.value && webSearch.value,
        attachments: pending.length ? pending : undefined,
      },
      { signal: controller.signal, onEvent },
    );
  } catch (error: unknown) {
    const aborted =
      (error instanceof Error || error instanceof DOMException) &&
      (error.name === 'AbortError' || controller?.signal.aborted === true);
    assistant.streaming = false;
    statusText.value = '';
    if (aborted) {
      if (!assistant.content && !assistant.reasoning) {
        // 一个字都没产出就停止：移除占位，保留用户消息
        const index = messages.value.indexOf(assistant);
        if (index >= 0) messages.value.splice(index, 1);
      }
    } else {
      const message = errorMessage(error, '发送失败，请重试');
      assistant.error = message;
      ElMessage.error(message);
    }
  } finally {
    sending.value = false;
    assistant.streaming = false;
    controller = null;
    statusText.value = '';
    scrollToBottom();
    void refreshConversations();
    // 输出结束（正常 / 出错 / 手动停止）后把焦点还回输入框，方便连续追问
    await nextTick();
    inputRef.value?.focus();
  }
}

onMounted(async () => {
  loadThinking();
  // 消息内容因 Markdown 渲染、代码高亮或图片加载而撑高时，若用户本来就在底部就自动跟随
  const container = messageListRef.value;
  const content = container?.firstElementChild;
  if (content && typeof ResizeObserver !== 'undefined') {
    contentResizeObserver = new ResizeObserver(() => {
      const el = messageListRef.value;
      if (!el) return;
      if (atBottom.value) el.scrollTop = el.scrollHeight;
      syncScrollState();
    });
    contentResizeObserver.observe(content);
  }
  // 先读 AI 设置拿到当前输入上限，再加载会话，确保历史消息与顶栏用同一个分母
  try {
    const config = await getAiSettingsApi();
    modelLabel.value = config.modelName || config.model || 'AI 助手';
    contextLimit.value = config.maxInputTokens ?? 32768;
    // 全局「思考模式」为关闭思考类方案时视为模型不支持思考，聊天页不提供开关
    thinkingSupported.value = !isThinkingOffMode(config.thinkingMode);
    searchSupported.value = config.hasSearchApiKey;
    multimodal.value = config.multimodal;
  } catch {
    /* 模型名称仅作展示，读取失败保持默认；思考开关保持隐藏（安全默认） */
  }
  loadingConversations.value = true;
  try {
    const list = await listChatConversationsApi();
    conversations.value = list;
    const first = list[0];
    if (first) void selectConversation(first);
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '加载对话列表失败');
  } finally {
    loadingConversations.value = false;
  }
});

onBeforeUnmount(() => {
  contentResizeObserver?.disconnect();
  contentResizeObserver = null;
});
</script>

<template>
  <div
    class="chat-page relative flex h-[calc(100dvh-109px)] overflow-hidden border border-(--el-border-color-light) bg-(--el-bg-color) xl:h-[calc(100dvh-117px)] 2xl:h-[calc(100dvh-125px)]"
  >
    <div v-if="sidebarOpen" class="absolute inset-0 z-10 bg-black/30 md:hidden" @click="sidebarOpen = false" />

    <aside
      class="absolute inset-y-0 left-0 z-20 flex w-[232px] shrink-0 flex-col border-r border-(--el-border-color-lighter) bg-(--el-fill-color-lighter) transition-transform duration-200 md:static md:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="p-3">
        <ElButton type="primary" class="w-full!" :disabled="sending" @click="newChat">
          <UIcon name="i-lucide-plus" class="mr-1 h-4 w-4" />新对话
        </ElButton>
      </div>

      <ElScrollbar class="min-h-0 flex-1">
        <div class="space-y-0.5 px-2 pb-3">
          <p
            v-if="loadingConversations && !conversations.length"
            class="px-2 py-6 text-center text-[12px] text-(--el-text-color-placeholder)"
          >
            加载中…
          </p>
          <p
            v-else-if="!conversations.length"
            class="px-2 py-6 text-center text-[12px] text-(--el-text-color-placeholder)"
          >
            还没有对话记录
          </p>
          <div
            v-for="item in conversations"
            :key="item.id"
            class="group flex cursor-pointer items-center gap-1 px-2.5 py-2 text-[12.5px] transition-colors"
            :class="
              currentId === item.id
                ? 'bg-(--el-color-primary-light-9) text-(--el-color-primary)'
                : 'text-(--el-text-color-regular) hover:bg-(--el-fill-color)'
            "
            @click="selectConversation(item)"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate leading-5">{{ item.title }}</p>
              <p class="mt-0.5 text-[11px] text-(--el-text-color-placeholder)">{{ formatTime(item.updatedAt) }}</p>
            </div>
            <button
              type="button"
              class="flex h-6 w-6 shrink-0 items-center justify-center opacity-0 transition-opacity group-hover:opacity-100 hover:text-(--el-color-primary)"
              :class="currentId === item.id ? 'opacity-100' : ''"
              title="重命名"
              aria-label="重命名对话"
              @click.stop="renameConversation(item)"
            >
              <UIcon name="i-lucide-pencil" class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              class="flex h-6 w-6 shrink-0 items-center justify-center opacity-0 transition-opacity group-hover:opacity-100 hover:text-(--el-color-danger)"
              :class="currentId === item.id ? 'opacity-100' : ''"
              title="删除对话"
              aria-label="删除对话"
              @click.stop="removeConversation(item)"
            >
              <UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </ElScrollbar>

      <div
        class="border-t border-(--el-border-color-lighter) px-3 py-2 text-[11px] leading-relaxed text-(--el-text-color-placeholder)"
      >
        长对话会自动压缩较早上下文
      </div>
    </aside>

    <section class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-12 shrink-0 items-center gap-2 border-b border-(--el-border-color-lighter) px-3 sm:px-4">
        <ElButton text class="px-1.5! md:hidden!" aria-label="对话列表" @click="sidebarOpen = true">
          <UIcon name="i-lucide-panel-left" class="h-4 w-4" />
        </ElButton>
        <div class="flex min-w-0 flex-1 items-center gap-1">
          <p class="truncate text-[13px] font-medium text-(--el-text-color-primary)">{{ activeTitle }}</p>
          <ElButton
            v-if="currentId"
            text
            size="small"
            class="shrink-0! px-1! text-(--el-text-color-secondary)!"
            aria-label="重命名当前对话"
            @click="renameActiveConversation"
          >
            <UIcon name="i-lucide-pencil" class="h-3.5 w-3.5" />
          </ElButton>
        </div>
        <span
          class="hidden shrink-0 items-center gap-1 text-[11.5px] text-(--el-text-color-placeholder) sm:inline-flex"
        >
          <UIcon name="i-lucide-sparkles" class="h-3.5 w-3.5" />{{ modelLabel }}
        </span>
        <!-- 上下文占用：最近一轮送入模型的 token 与上限占比 -->
        <span
          v-if="contextUsage"
          class="hidden shrink-0 items-center gap-1.5 text-[11.5px] text-(--el-text-color-placeholder) sm:inline-flex"
          :title="`上下文 ${contextUsage.tokens} / ${contextUsage.limit} token（占用 ${contextUsage.percent}%）`"
        >
          <UIcon name="i-lucide-gauge" class="h-3.5 w-3.5" />
          上下文 {{ formatTokens(contextUsage.tokens) }} / {{ formatTokens(contextUsage.limit) }}
          <span class="h-1 w-12 overflow-hidden rounded-full bg-(--el-fill-color)">
            <span
              class="block h-full rounded-full bg-(--el-color-primary) transition-[width] duration-300"
              :style="{ width: `${contextUsage.percent}%` }"
            />
          </span>
        </span>
        <ElButton text class="px-1.5! md:hidden!" aria-label="新对话" @click="newChat">
          <UIcon name="i-lucide-plus" class="h-4 w-4" />
        </ElButton>
      </header>

      <div class="relative min-h-0 flex-1">
        <div ref="messageListRef" class="h-full overflow-y-auto" @scroll.passive="syncScrollState">
          <div class="mx-auto w-full max-w-5xl px-3 py-4 sm:px-6">
            <div
              v-if="!hasMessages && !loadingMessages"
              class="flex flex-col items-center justify-center py-16 text-center sm:py-24"
            >
              <span
                class="flex h-12 w-12 items-center justify-center bg-(--el-color-primary-light-9) text-(--el-color-primary)"
              >
                <UIcon name="i-lucide-sparkles" class="h-6 w-6" />
              </span>
              <h2 class="mt-4 text-[17px] font-semibold text-(--el-text-color-primary)">有什么可以帮你？</h2>
              <p class="mt-2 max-w-md text-[12.5px] leading-relaxed text-(--el-text-color-placeholder)">
                支持 Markdown、代码高亮与多轮对话；输入/输出上限与模型在「站点设置 → AI 文本模型」中配置，
                输出上限留空则由模型按自身最大输出。
              </p>
            </div>

            <p v-if="loadingMessages" class="py-10 text-center text-[12.5px] text-(--el-text-color-placeholder)">
              正在加载对话…
            </p>

            <template v-else>
              <div
                v-if="summary"
                class="mb-4 border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter) px-3 py-2 text-[12px] text-(--el-text-color-secondary)"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="inline-flex items-center gap-1.5">
                    <UIcon name="i-lucide-minimize-2" class="h-3.5 w-3.5" />较早的对话已自动压缩为摘要参与上下文
                  </span>
                  <button type="button" class="shrink-0 text-(--el-color-primary)" @click="showSummary = !showSummary">
                    {{ showSummary ? '收起' : '查看摘要' }}
                  </button>
                </div>
                <p v-if="showSummary" class="mt-2 whitespace-pre-wrap leading-relaxed">{{ summary }}</p>
              </div>

              <AdminChatMessage
                v-for="message in messages"
                :key="message.id"
                :role="message.role"
                :content="message.content"
                :reasoning="message.reasoning"
                :attachments="message.attachments"
                :created-at="message.createdAt"
                :streaming="message.streaming"
                :error="message.error"
                :avatar="message.role === 'user' ? authorAvatar : ''"
                :sent-at="message.sentAt"
                :completed-at="message.completedAt"
                :duration-ms="message.durationMs"
                :usage="message.usage"
                :context-limit="contextLimit"
              />

              <p v-if="statusText" class="mt-2 flex items-center gap-2 text-[12px] text-(--el-text-color-placeholder)">
                <span
                  class="inline-block h-3 w-3 animate-spin rounded-full border-2 border-(--el-color-primary) border-t-transparent"
                />
                {{ statusText }}
              </p>
            </template>
          </div>
        </div>

        <Transition
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="translate-y-1.5 opacity-0"
          leave-active-class="transition duration-100 ease-in"
          leave-to-class="translate-y-1.5 opacity-0"
        >
          <ElButton
            v-if="showScrollBottom"
            class="absolute right-5 bottom-4 shadow-md!"
            circle
            title="滚动到底部"
            aria-label="滚动到底部"
            @click="scrollToBottom(true)"
          >
            <UIcon name="i-lucide-arrow-down" class="h-4 w-4" />
          </ElButton>
        </Transition>
      </div>

      <div class="shrink-0 bg-(--el-bg-color) px-3 pb-3 pt-2 sm:px-6">
        <div class="mx-auto w-full max-w-5xl">
          <div
            class="chat-composer"
            :class="{ 'is-dragover': dragOver }"
            @paste.capture="onPaste"
            @dragenter="onDragEnter"
            @dragover="onDragOver"
            @dragleave="onDragLeave"
            @drop="onDrop"
          >
            <div v-if="pendingAttachments.length" class="mb-2 flex flex-wrap gap-2">
              <div v-for="(att, index) in pendingAttachments" :key="`${att.url}-${index}`" class="chat-att-chip">
                <img
                  v-if="att.mime.startsWith('image/')"
                  :src="att.url"
                  :alt="att.name"
                  class="h-14 w-14 object-cover"
                />
                <span
                  v-else
                  class="flex h-14 max-w-44 items-center gap-1.5 px-2.5 text-[11.5px] text-(--el-text-color-secondary)"
                >
                  <UIcon name="i-lucide-file-text" class="h-4 w-4 shrink-0" />
                  <span class="truncate">{{ att.name }}</span>
                </span>
                <button
                  type="button"
                  class="chat-att-remove"
                  :aria-label="`移除 ${att.name}`"
                  title="移除"
                  @click="removeAttachment(index)"
                >
                  <UIcon name="i-lucide-x" class="h-3 w-3" />
                </button>
              </div>
            </div>

            <ElInput
              ref="inputRef"
              v-model="input"
              type="textarea"
              :autosize="{ minRows: 1, maxRows: 6 }"
              resize="none"
              placeholder="给 AI 助手发送消息，Enter 发送，Shift + Enter 换行；可粘贴或拖入图片/文件"
              class="chat-input"
              :disabled="sending"
              @keydown="onInputKeydown"
            />

            <div class="mt-2 flex items-center gap-1.5">
              <button
                v-if="thinkingSupported"
                type="button"
                class="chat-pill"
                :class="{ 'is-active': thinking }"
                :aria-pressed="thinking"
                :title="thinking ? '深度思考已开启：模型会先推理再作答' : '深度思考已关闭：直接作答'"
                @click="toggleThinking"
              >
                <UIcon name="i-lucide-brain" class="h-3.5 w-3.5" />
                深度思考
              </button>
              <button
                v-if="searchSupported"
                type="button"
                class="chat-pill"
                :class="{ 'is-active': webSearch }"
                :aria-pressed="webSearch"
                :title="webSearch ? '联网搜索已开启：需要时自动检索网页' : '联网搜索已关闭：仅用站内知识库'"
                @click="toggleSearch"
              >
                <UIcon name="i-lucide-globe" class="h-3.5 w-3.5" />
                联网搜索
              </button>
              <span class="flex-1" />
              <button
                type="button"
                class="chat-icon-btn"
                :disabled="sending || uploadingAttachment"
                title="上传图片或文件"
                aria-label="上传图片或文件"
                @click="fileInput?.click()"
              >
                <UIcon name="i-lucide-paperclip" class="h-[18px] w-[18px]" />
              </button>
              <button
                v-if="sending"
                type="button"
                class="chat-send-btn is-stop"
                title="停止生成"
                aria-label="停止生成"
                @click="stopGenerate"
              >
                <UIcon name="i-lucide-square" class="h-3.5 w-3.5" />
              </button>
              <button
                v-else
                type="button"
                class="chat-send-btn"
                :disabled="!canSend"
                title="发送"
                aria-label="发送"
                @click="sendMessage"
              >
                <UIcon name="i-lucide-arrow-up" class="h-[18px] w-[18px]" />
              </button>
            </div>
            <input ref="fileInput" type="file" multiple class="hidden" :accept="fileAccept" @change="onFilesSelected" />
          </div>
          <p class="mt-2 text-center text-[11px] text-(--el-text-color-placeholder)">
            AI 生成内容仅供参考，请自行核实关键信息
          </p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.chat-input :deep(.el-textarea__inner) {
  padding: 2px 0;
  border: 0;
  background: transparent;
  box-shadow: none !important;
  font-size: 14px;
  line-height: 1.7;
  resize: none;
}

.chat-composer {
  padding: 12px 14px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 16px;
  background: var(--el-bg-color);
  transition: border-color 0.15s;
}

.chat-composer:focus-within {
  border-color: var(--el-color-primary);
}

/* 拖入文件时高亮输入框，明确「松手即上传」 */
.chat-composer.is-dragover {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.chat-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.4;
  transition:
    color 0.15s,
    border-color 0.15s,
    background 0.15s;
}

.chat-pill:hover {
  color: var(--el-text-color-primary);
}

.chat-pill.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.chat-icon-btn {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: var(--el-text-color-secondary);
  transition:
    background 0.15s,
    color 0.15s;
}

.chat-icon-btn:hover:not(:disabled) {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.chat-icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.chat-send-btn {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--el-color-primary);
  color: #fff;
  transition:
    opacity 0.15s,
    background 0.15s;
}

.chat-send-btn:hover:not(:disabled) {
  opacity: 0.88;
}

.chat-send-btn:disabled {
  background: var(--el-fill-color-darker);
  color: var(--el-text-color-placeholder);
  cursor: not-allowed;
}

.chat-send-btn.is-stop {
  background: var(--el-color-danger);
}

.chat-att-chip {
  position: relative;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
}

.chat-att-chip img {
  display: block;
  border-radius: 9px;
}

.chat-att-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--el-text-color-secondary);
  color: #fff;
}

.chat-att-remove:hover {
  background: var(--el-color-danger);
}
</style>
