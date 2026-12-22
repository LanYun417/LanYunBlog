/**
 * 后台 AI 对话：发送消息并流式返回（SSE）。
 *
 * 事件体（data: JSON）：
 * - start      { conversationId, title, model, userMessageId, userCreatedAt }
 * - status     { text }              压缩上下文等阶段提示，空串表示结束
 * - compressed { summary }           本轮触发了上下文自动压缩
 * - reasoning  { content }           思考型模型的思考增量
 * - content    { content }           正文增量
 * - usage      { promptTokens, completionTokens, totalTokens, contextLimit, source }
 * - done       { conversationId, title, messageId, createdAt, content, reasoning, durationMs }
 * - error      { message }
 * - aborted    { conversationId, createdAt? }  用户主动停止，已保存已生成的片段
 *
 * 校验/配置错误在建立流之前以正常 JSON 响应返回（HTTP 4xx），
 * 建立流后上游或压缩失败走 error 事件。
 */
import { PassThrough } from 'node:stream';
import { sendStream } from 'h3';
import { isThinkingOffMode } from '#shared/utils/aiThinking';

interface ChatSendBody {
  conversationId?: unknown;
  content?: unknown;
  /** 深度思考开关：true 开启思考，false/缺省沿用 AI 设置的关闭思考方案 */
  thinking?: unknown;
  /** 联网搜索开关：false 禁用本轮 web_search 工具，缺省启用（需已配置搜索 Key） */
  webSearch?: unknown;
  /** 本轮附件：图片/文本文件，须先经上传接口落到 /uploads/ */
  attachments?: unknown;
}

const MAX_ATTACHMENTS = 5;

/** 校验并收敛附件列表：只接受站内 /uploads/ 路径，非法项静默丢弃 */
function normalizeAttachments(raw: unknown): ChatAttachment[] {
  if (!Array.isArray(raw)) return [];
  const result: ChatAttachment[] = [];
  for (const item of raw.slice(0, MAX_ATTACHMENTS)) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { url?: unknown; name?: unknown; mime?: unknown; size?: unknown };
    const url = typeof entry.url === 'string' ? entry.url.trim() : '';
    if (!url.startsWith('/uploads/') || url.includes('..') || url.length > 300) continue;
    const name = (typeof entry.name === 'string' ? entry.name.trim() : '').slice(0, 120) || '附件';
    const mime = (typeof entry.mime === 'string' ? entry.mime.trim() : '').slice(0, 100);
    const size =
      typeof entry.size === 'number' && Number.isFinite(entry.size) ? Math.max(0, Math.round(entry.size)) : 0;
    result.push({ url, name, mime, size });
  }
  return result;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  assertRateLimit(event, 'ai-chat', 60_000, 30);

  const body = await readJson<ChatSendBody>(event);
  const attachments = normalizeAttachments(body.attachments);
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content && !attachments.length) apiError('消息内容不能为空', 400);
  if (content) assertLength(content, 20000, '消息');

  const config = getAiSettings();
  if (!config.apiKey) apiError('请先在站点设置中配置 AI API Key', 400);
  if (!config.model) apiError('请先在站点设置中配置 AI 模型 ID', 400);
  if (!config.baseUrl) apiError('请先在站点设置中配置 AI 请求地址', 400);
  // 全局「思考模式」为关闭思考类时视为模型不支持思考：忽略开关，始终按关闭思考方案请求
  const thinking = body.thinking === true && !isThinkingOffMode(config.thinkingMode);

  let conversationId = Number(body.conversationId);
  if (!Number.isInteger(conversationId) || conversationId <= 0) conversationId = 0;
  let conversation = conversationId > 0 ? getConversation(conversationId) : null;
  if (conversationId > 0 && !conversation) notFound('对话不存在或已被删除');

  const fallbackTitle = content || attachments[0]?.name || '新对话';
  if (!conversation) {
    conversation = createConversation(makeConversationTitle(fallbackTitle), config.model);
    conversationId = conversation.id;
  }

  const userMessage = addMessage(conversationId, 'user', content, '', { attachments });
  const title = ensureConversationTitle(conversationId, fallbackTitle);

  const stream = new PassThrough();
  const sendEvent = (payload: Record<string, unknown>): void => {
    if (!stream.writableEnded) stream.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  setHeader(event, 'Content-Type', 'text/event-stream; charset=utf-8');
  setHeader(event, 'Cache-Control', 'no-cache, no-transform');
  setHeader(event, 'Connection', 'keep-alive');
  setHeader(event, 'X-Accel-Buffering', 'no');
  setResponseStatus(event, 200);

  const controller = new AbortController();
  let aborted = false;
  event.node.res.on('close', () => {
    // 响应正常结束（writableEnded）不算中断；客户端主动停止/断线才取消上游
    if (!event.node.res.writableEnded) {
      aborted = true;
      controller.abort();
    }
  });

  sendEvent({
    type: 'start',
    conversationId,
    title,
    model: config.model,
    userMessageId: userMessage.id,
    userCreatedAt: userMessage.createdAt,
  });

  void (async () => {
    let partialContent = '';
    let partialReasoning = '';
    // 本轮计时：包含上下文整理与模型生成，作为「回答耗时」展示
    const startedAt = Date.now();
    try {
      const context = await buildChatContext(conversation, config, () => {
        sendEvent({ type: 'status', text: '上下文较长，正在自动压缩较早的对话…' });
      });
      sendEvent({ type: 'status', text: '' });
      if (context.compressed) sendEvent({ type: 'compressed', summary: context.summary });

      // 工具调用循环：模型按需检索文章知识库与联网搜索，最多执行若干轮后强制收尾
      const messages = context.messages;
      // 联网搜索开关：请求显式关闭或未配置搜索 Key 时不挂载 web_search 工具
      const webSearchEnabled = Boolean(config.searchApiKey) && body.webSearch !== false;
      const tools = webSearchEnabled ? [...ARTICLE_TOOLS, WEB_SEARCH_TOOL] : ARTICLE_TOOLS;
      const MAX_TOOL_ROUNDS = 4;
      let rounds = 0;
      const contentFilter = createLeadingTimeFilter();
      /** 最后一轮上游回传的上下文占用；网关不支持 include_usage 时为空 */
      let upstreamUsage: ChatUsage | undefined;
      /** 累计输出 token（多轮工具调用时逐轮累加） */
      let generatedTokens = 0;
      for (;;) {
        const allowTools = rounds < MAX_TOOL_ROUNDS;
        const result = await streamChatCompletion(config, messages, {
          signal: controller.signal,
          tools: allowTools ? tools : undefined,
          thinking,
          onDelta: (delta) => {
            if (delta.reasoning) {
              partialReasoning += delta.reasoning;
              sendEvent({ type: 'reasoning', content: delta.reasoning });
            }
            if (delta.content) {
              const visible = contentFilter.push(delta.content);
              if (visible) {
                partialContent += visible;
                sendEvent({ type: 'content', content: visible });
              }
            }
          },
        });

        if (result.usage) {
          upstreamUsage = result.usage;
          generatedTokens += result.usage.completionTokens;
        }

        if (!allowTools || !result.toolCalls.length) break;

        // 把模型这轮的工具调用意图与执行结果回填进上下文，继续下一轮
        messages.push({
          role: 'assistant',
          content: result.content || '',
          tool_calls: result.toolCalls.map((call) => ({
            id: call.id,
            type: 'function' as const,
            function: { name: call.name, arguments: call.arguments },
          })),
        });
        for (const call of result.toolCalls) {
          const isWebSearch = call.name === 'web_search';
          sendEvent({ type: 'status', text: isWebSearch ? '正在联网搜索…' : '正在检索文章知识库…' });
          const output = isWebSearch
            ? await executeWebSearch(config.searchApiKey, call.arguments)
            : executeArticleTool(call.name, call.arguments);
          messages.push({ role: 'tool', tool_call_id: call.id, content: output });
        }
        rounds += 1;
      }

      // 放出开头缓冲里剩余的正文（不足时间前缀长度或根本不是前缀的情况）
      const tail = contentFilter.flush();
      if (tail) {
        partialContent += tail;
        sendEvent({ type: 'content', content: tail });
      }

      if (!partialContent.trim() && !partialReasoning.trim()) {
        throw new Error('模型未返回有效内容');
      }

      // 用量：优先用上游回传的 token 数，没有就按文本估算（标记来源）
      const estimated = estimateUsage(messages, partialContent);
      const usage: ChatUsage = upstreamUsage
        ? {
            promptTokens: upstreamUsage.promptTokens || estimated.promptTokens,
            completionTokens: generatedTokens || upstreamUsage.completionTokens,
            totalTokens: 0,
          }
        : estimated;
      usage.totalTokens = usage.promptTokens + usage.completionTokens;
      const contextLimit = resolveContextLimit(config);
      const durationMs = Date.now() - startedAt;

      const saved = addMessage(conversationId, 'assistant', partialContent, partialReasoning, {
        durationMs,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        usageSource: upstreamUsage ? 'upstream' : 'estimated',
      });
      sendEvent({
        type: 'usage',
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        contextLimit,
        source: upstreamUsage ? 'upstream' : 'estimated',
      });
      sendEvent({
        type: 'done',
        conversationId,
        title,
        messageId: saved.id,
        createdAt: saved.createdAt,
        content: partialContent,
        reasoning: partialReasoning,
        compressed: context.compressed,
        durationMs,
      });
    } catch (error: unknown) {
      let partialCreatedAt = '';
      if (partialContent || partialReasoning) {
        try {
          partialCreatedAt = addMessage(conversationId, 'assistant', partialContent, partialReasoning, {
            durationMs: Date.now() - startedAt,
          }).createdAt;
        } catch {
          // 部分结果保存失败不影响通知客户端
        }
      }
      if (aborted) {
        sendEvent({ type: 'aborted', conversationId, createdAt: partialCreatedAt || undefined });
      } else {
        sendEvent({
          type: 'error',
          message: (error instanceof Error && error.message) || 'AI 对话失败，请稍后重试',
        });
      }
    } finally {
      stream.end();
    }
  })();

  return sendStream(event, stream);
});
