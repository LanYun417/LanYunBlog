<script setup lang="ts">
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import katex from 'katex';
import { marked } from 'marked';
import 'katex/dist/katex.min.css';

import type { ChatAttachment } from '~/api';

const props = defineProps<{
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  /** 用户消息携带的附件（图片缩略图 / 文件卡片） */
  attachments?: ChatAttachment[];
  createdAt?: string;
  streaming?: boolean;
  error?: string;
  /** 用户消息头像（后台「关于我」的作者头像） */
  avatar?: string;
  /** 发送时间（毫秒时间戳） */
  sentAt?: number;
  /** 回答完成时间（毫秒时间戳） */
  completedAt?: number;
  /** 本轮回答耗时（毫秒） */
  durationMs?: number;
  /** 本轮 token 用量（上下文占用 / 输出） */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    contextLimit: number;
    source: 'upstream' | 'estimated';
  };
  /** 当前生效的上下文上限（统一分母，避免中途改设置后同一对话出现多个上限） */
  contextLimit?: number;
}>();

/** 消息时间：当天显示 HH:mm，跨天显示 MM-DD HH:mm，title 保留完整时间 */
function formatMessageTime(value: string): string {
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const hm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? hm : `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${hm}`;
}

/** 时钟时间（到秒） */
function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

/** token 数：过万折成 k */
function formatTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(Math.round(value));
}

/** 消息下方的元信息：发送时间 / 耗时 / 完成时间 / 上下文占用 */
const metaText = computed(() => {
  const parts: string[] = [];
  if (props.role === 'user') {
    if (props.sentAt) parts.push(`发送于 ${formatClock(props.sentAt)}`);
    return parts.join(' · ');
  }
  if (props.durationMs) parts.push(`用时 ${(props.durationMs / 1000).toFixed(1)} 秒`);
  if (props.completedAt) parts.push(`完成于 ${formatClock(props.completedAt)}`);
  const usage = props.usage;
  if (usage && usage.promptTokens > 0) {
    const limit = props.contextLimit || usage.contextLimit || 0;
    const percent = limit ? Math.min(100, Math.round((usage.promptTokens / limit) * 100)) : 0;
    parts.push(`上下文 ${formatTokens(usage.promptTokens)}${limit ? `/${formatTokens(limit)}` : ''}`);
    if (limit) parts.push(`占用 ${percent}%`);
    parts.push(`输出 ${formatTokens(usage.completionTokens)}`);
    if (usage.source === 'estimated') parts.push('用量为估算');
  }
  return parts.join(' · ');
});

const contentRef = ref<HTMLElement | null>(null);
const reasoningRef = ref<HTMLElement | null>(null);
const reasoningPinned = ref(true);
const copied = ref(false);

/** 思考区有独立滚动条：流式增长时跟随到底部；用户手动上翻后暂停跟随 */
function scrollReasoningToBottom(): void {
  const el = reasoningRef.value;
  if (el) el.scrollTop = el.scrollHeight;
}

function onReasoningScroll(): void {
  const el = reasoningRef.value;
  if (!el) return;
  reasoningPinned.value = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
}

watch(
  () => props.reasoning,
  () => {
    if (!props.streaming || !reasoningPinned.value) return;
    nextTick(scrollReasoningToBottom);
  },
);

watch(
  () => props.streaming,
  (value) => {
    if (value) {
      reasoningPinned.value = true;
      nextTick(scrollReasoningToBottom);
    }
  },
);

interface MathToken {
  token: string;
  tex: string;
  display: boolean;
}

const MATH_PLACEHOLDER = 'xlykatexplaceholder';

/**
 * 助手消息按 Markdown + KaTeX 渲染：
 * 1. 先把代码块/行内代码替换成占位符，避免代码里的 $ 被误判为公式；
 * 2. 提取 $$...$$（块级）与 $...$（行内）公式为占位符，防止 marked 把 _、^ 等转成斜体；
 * 3. marked 解析 + DOMPurify 清洗；
 * 4. 最后把占位符替换为 KaTeX 生成的 HTML（KaTeX 自身转义 TeX 内容，安全）。
 */
const rendered = computed(() => {
  if (props.role !== 'assistant' || !props.content) return '';

  const codeBlocks: string[] = [];
  let source = props.content.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const token = `XLYCODE${codeBlocks.length}X`;
    codeBlocks.push(match);
    return token;
  });

  const mathTokens: MathToken[] = [];
  const stash = (tex: string, display: boolean): string => {
    const token = `${MATH_PLACEHOLDER}${mathTokens.length}X`;
    mathTokens.push({ token, tex: tex.trim(), display });
    return token;
  };
  source = source.replace(/\$\$([\s\S]+?)\$\$/g, (_match, tex: string) => stash(tex, true));
  // 行内公式：$ 后不能紧跟空格，避免误伤货币金额
  source = source.replace(/(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (_match, tex: string) => stash(tex, false));
  source = source.replace(/XLYCODE(\d+)X/g, (_match, index: string) => codeBlocks[Number(index)] ?? '');

  const html = marked.parse(source, { gfm: true, breaks: true, async: false }) as string;
  let result = DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, ADD_ATTR: ['target', 'rel'] });

  // 回答里的链接一律新标签页打开，避免点开来源链接后覆盖当前对话
  result = result.replace(/<a\s+(?![^>]*\btarget=)/gi, '<a target="_blank" rel="noopener noreferrer" ');

  for (const { token, tex, display } of mathTokens) {
    if (!tex) continue;
    const mathHtml = katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: false });
    const wrapped = display
      ? `<span class="chat-math-block">${mathHtml}</span>`
      : `<span class="chat-math-inline">${mathHtml}</span>`;
    // 块级公式占位符若独占一个 <p>，直接替换掉外层 <p> 避免嵌套
    result = result.replace(new RegExp(`<p>${token}</p>`, 'g'), wrapped).replaceAll(token, wrapped);
  }
  return result;
});

/** 流式结束后再给代码块做高亮与复制按钮（流式过程中反复重渲染，不做重活） */
function enhanceCodeBlocks(): void {
  const root = contentRef.value;
  if (!root) return;
  for (const code of Array.from(root.querySelectorAll('pre code'))) {
    const element = code as HTMLElement;
    if (!element.dataset.hljsDone) {
      try {
        hljs.highlightElement(element);
      } catch {
        // 高亮失败保持纯文本
      }
      element.dataset.hljsDone = '1';
    }
    const pre = element.parentElement;
    if (!pre || pre.querySelector('.chat-code-copy')) continue;
    pre.classList.add('chat-pre');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-code-copy';
    button.textContent = '复制';
    button.addEventListener('click', () => {
      const text = element.textContent ?? '';
      void navigator.clipboard
        ?.writeText(text)
        .then(() => {
          button.textContent = '已复制';
          window.setTimeout(() => {
            button.textContent = '复制';
          }, 1500);
        })
        .catch(() => {
          /* 剪贴板不可用时保持原样 */
        });
    });
    pre.appendChild(button);
  }
}

function copyAll(): void {
  void navigator.clipboard
    ?.writeText(props.content)
    .then(() => {
      copied.value = true;
      window.setTimeout(() => {
        copied.value = false;
      }, 1500);
    })
    .catch(() => {
      /* 剪贴板不可用时忽略 */
    });
}

onMounted(() => {
  if (!props.streaming) nextTick(enhanceCodeBlocks);
});

watch(
  () => [props.content, props.streaming] as const,
  () => {
    if (!props.streaming) nextTick(enhanceCodeBlocks);
  },
);
</script>

<template>
  <div class="chat-message" :class="role">
    <div class="chat-avatar" :class="{ 'is-image': role === 'user' && avatar }">
      <img v-if="role === 'user' && avatar" :src="avatar" alt="" class="h-full w-full object-cover" />
      <UIcon v-else :name="role === 'user' ? 'i-lucide-user-round' : 'i-lucide-bot'" class="h-4 w-4" />
    </div>

    <div class="chat-message-main">
      <div v-if="role === 'assistant' && reasoning" class="chat-reasoning">
        <details :open="Boolean(streaming) && !content">
          <summary>
            <UIcon name="i-lucide-brain" class="h-3.5 w-3.5 shrink-0" />
            <span>{{ streaming && !content ? '思考中…' : '思考过程' }}</span>
          </summary>
          <div ref="reasoningRef" class="chat-reasoning-body" @scroll.passive="onReasoningScroll">{{ reasoning }}</div>
        </details>
      </div>

      <div v-if="role === 'user' && attachments?.length" class="chat-attachments">
        <template v-for="(att, index) in attachments" :key="`${att.url}-${index}`">
          <a
            v-if="att.mime.startsWith('image/')"
            :href="att.url"
            target="_blank"
            rel="noopener noreferrer"
            class="chat-att-image"
            :title="att.name"
          >
            <img :src="att.url" :alt="att.name" />
          </a>
          <a v-else :href="att.url" target="_blank" rel="noopener noreferrer" class="chat-att-file" :title="att.name">
            <UIcon name="i-lucide-file-text" class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ att.name }}</span>
          </a>
        </template>
      </div>
      <div v-if="role === 'user' && content" class="chat-bubble-user">{{ content }}</div>
      <span v-if="role === 'user' && createdAt" class="chat-msg-time" :title="createdAt">
        {{ formatMessageTime(createdAt) }}
      </span>

      <div v-else class="chat-assistant-body">
        <!-- eslint-disable vue/no-v-html -- Markdown 已由 DOMPurify 清洗 -->
        <div
          v-if="rendered"
          ref="contentRef"
          class="chat-md"
          :class="{ 'is-streaming': streaming }"
          v-html="rendered"
        />
        <!-- eslint-enable vue/no-v-html -->
        <div v-else-if="streaming" class="chat-thinking">
          <span class="chat-dots" aria-hidden="true"><i /><i /><i /></span>
          <span>{{ reasoning ? '正在思考…' : '正在生成…' }}</span>
        </div>

        <div v-if="error" class="chat-error">
          <UIcon name="i-lucide-circle-alert" class="h-3.5 w-3.5 shrink-0" />
          <span>{{ error }}</span>
        </div>

        <div v-if="!streaming && (content || createdAt)" class="chat-msg-actions">
          <button v-if="content" type="button" class="chat-action" @click="copyAll">
            {{ copied ? '已复制' : '复制' }}
          </button>
          <span v-if="createdAt" class="chat-msg-time" :title="createdAt">{{ formatMessageTime(createdAt) }}</span>
        </div>
      </div>

      <p v-if="metaText" class="chat-meta" :class="role">{{ metaText }}</p>
    </div>
  </div>
</template>

<style scoped>
.chat-message {
  display: flex;
  gap: 10px;
  padding: 10px 0;
}

.chat-message.user {
  flex-direction: row-reverse;
}

.chat-avatar {
  display: flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.chat-message.user .chat-avatar {
  background: var(--el-color-primary);
  color: #fff;
}

/* 用户消息用作者头像：原样铺满圆形头像位 */
.chat-avatar.is-image {
  overflow: hidden;
  background: var(--el-fill-color);
}

.chat-message-main {
  min-width: 0;
  max-width: min(86%, 780px);
}

.chat-message.user .chat-message-main {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.chat-bubble-user {
  padding: 8px 12px;
  border-radius: 4px;
  background: var(--el-color-primary-light-9);
  color: var(--el-text-color-primary);
  font-size: 13.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.chat-attachments {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  margin-bottom: 6px;
}

.chat-att-image {
  display: block;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.chat-att-image img {
  display: block;
  width: 120px;
  height: 120px;
  object-fit: cover;
}

.chat-att-file {
  display: inline-flex;
  max-width: 220px;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.chat-att-file:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

.chat-assistant-body {
  color: var(--el-text-color-primary);
  font-size: 13.5px;
  line-height: 1.75;
}

.chat-thinking {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-placeholder);
  font-size: 12.5px;
}

.chat-dots {
  display: inline-flex;
  gap: 3px;
}

.chat-dots i {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--el-color-primary);
  animation: chat-dot 1.2s infinite ease-in-out;
}

.chat-dots i:nth-child(2) {
  animation-delay: 0.15s;
}

.chat-dots i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes chat-dot {
  0%,
  60%,
  100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.chat-reasoning {
  margin-bottom: 6px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
  font-size: 12px;
}

.chat-reasoning summary {
  display: flex;
  cursor: pointer;
  list-style: none;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  color: var(--el-text-color-secondary);
  user-select: none;
}

.chat-reasoning summary::-webkit-details-marker {
  display: none;
}

.chat-reasoning-body {
  max-height: 220px;
  overflow: auto;
  padding: 0 9px 8px;
  color: var(--el-text-color-secondary);
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.chat-error {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin-top: 5px;
  color: var(--el-color-danger);
  font-size: 12.5px;
  line-height: 1.6;
}

.chat-msg-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.chat-msg-time {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  line-height: 1;
}

/* 元信息行：发送时间 / 耗时 / 完成时间 / 上下文占用 */
.chat-meta {
  margin-top: 5px;
  color: var(--el-text-color-placeholder);
  font-size: 11.5px;
  line-height: 1.5;
}

.chat-meta.user {
  text-align: right;
}

.chat-action {
  cursor: pointer;
  border: 0;
  background: transparent;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  padding: 1px 2px;
  transition: color 0.15s;
}

.chat-action:hover {
  color: var(--el-color-primary);
}

/* Markdown 排版 */
.chat-md {
  word-break: break-word;
}

/* KaTeX 公式：块级公式独立居中显示，超长时可横向滚动；行内公式不撑破行高 */
.chat-md :deep(.chat-math-block) {
  display: block;
  margin: 0.7em 0;
  overflow-x: auto;
  overflow-y: hidden;
  text-align: center;
}

.chat-md :deep(.chat-math-inline) {
  display: inline-block;
  vertical-align: baseline;
}

.chat-md.is-streaming::after {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  background: var(--el-color-primary);
  content: '';
  vertical-align: -0.12em;
  animation: chat-caret 1s steps(1) infinite;
}

@keyframes chat-caret {
  50% {
    opacity: 0;
  }
}

.chat-md :deep(p) {
  margin: 0.45em 0;
}

.chat-md :deep(h1),
.chat-md :deep(h2),
.chat-md :deep(h3),
.chat-md :deep(h4) {
  margin: 0.85em 0 0.4em;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.chat-md :deep(h1) {
  font-size: 17px;
}

.chat-md :deep(h2) {
  font-size: 15.5px;
}

.chat-md :deep(h3) {
  font-size: 14px;
}

.chat-md :deep(ul),
.chat-md :deep(ol) {
  margin: 0.4em 0;
  padding-left: 1.45em;
}

.chat-md :deep(ul) {
  list-style: disc;
}

.chat-md :deep(ol) {
  list-style: decimal;
}

.chat-md :deep(li) {
  margin: 0.18em 0;
}

.chat-md :deep(blockquote) {
  margin: 0.6em 0;
  padding: 2px 0 2px 10px;
  border-left: 3px solid var(--el-border-color);
  color: var(--el-text-color-secondary);
}

.chat-md :deep(a) {
  color: var(--el-color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.chat-md :deep(code) {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--el-fill-color);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
}

.chat-md :deep(pre) {
  position: relative;
  margin: 0.65em 0;
  padding: 11px 13px;
  overflow: auto;
  border-radius: 4px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 12.5px;
  line-height: 1.6;
}

.chat-md :deep(pre code) {
  padding: 0;
  background: transparent;
  color: inherit;
  font-size: inherit;
  white-space: pre;
}

.chat-md :deep(pre code.chat-pre),
.chat-md :deep(.chat-pre) {
  padding-right: 36px;
}

.chat-md :deep(.chat-code-copy) {
  position: absolute;
  top: 6px;
  right: 6px;
  cursor: pointer;
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 3px;
  background: rgb(255 255 255 / 8%);
  color: #cbd5e1;
  font-size: 11px;
  line-height: 1;
  padding: 4px 6px;
}

.chat-md :deep(.chat-code-copy:hover) {
  background: rgb(255 255 255 / 16%);
  color: #fff;
}

.chat-md :deep(pre code .hljs-keyword),
.chat-md :deep(pre code .hljs-selector-tag),
.chat-md :deep(pre code .hljs-literal),
.chat-md :deep(pre code .hljs-section),
.chat-md :deep(pre code .hljs-doctag),
.chat-md :deep(pre code .hljs-name) {
  color: #ff7b72;
}

.chat-md :deep(pre code .hljs-string),
.chat-md :deep(pre code .hljs-regexp),
.chat-md :deep(pre code .hljs-addition) {
  color: #a5d6ff;
}

.chat-md :deep(pre code .hljs-number),
.chat-md :deep(pre code .hljs-attr),
.chat-md :deep(pre code .hljs-attribute),
.chat-md :deep(pre code .hljs-variable) {
  color: #79c0ff;
}

.chat-md :deep(pre code .hljs-comment),
.chat-md :deep(pre code .hljs-quote),
.chat-md :deep(pre code .hljs-deletion) {
  color: #8b949e;
}

.chat-md :deep(pre code .hljs-title),
.chat-md :deep(pre code .hljs-title.class_),
.chat-md :deep(pre code .hljs-title.function_),
.chat-md :deep(pre code .hljs-type) {
  color: #d2a8ff;
}

.chat-md :deep(pre code .hljs-built_in),
.chat-md :deep(pre code .hljs-symbol),
.chat-md :deep(pre code .hljs-bullet) {
  color: #79c0ff;
}

.chat-md :deep(table) {
  display: block;
  max-width: 100%;
  margin: 0.6em 0;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 12.5px;
}

.chat-md :deep(th),
.chat-md :deep(td) {
  padding: 5px 9px;
  border: 1px solid var(--el-border-color-light);
  text-align: left;
}

.chat-md :deep(th) {
  background: var(--el-fill-color-light);
  font-weight: 600;
}

.chat-md :deep(hr) {
  margin: 0.8em 0;
  border: 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.chat-md :deep(img) {
  max-width: 100%;
  border-radius: 4px;
}
</style>
