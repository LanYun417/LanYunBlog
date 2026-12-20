/**
 * 后台 AI 对话：发送消息并流式返回（SSE）。
 *
 * 事件体（data: JSON）：
 * - start      { conversationId, title, model }
 * - status     { text }              压缩上下文等阶段提示，空串表示结束
 * - compressed { summary }           本轮触发了上下文自动压缩
 * - reasoning  { content }           思考型模型的思考增量
 * - content    { content }           正文增量
 * - done       { conversationId, title, messageId, content, reasoning }
 * - error      { message }
 * - aborted    { conversationId }    用户主动停止，已保存已生成的片段
 *
 * 校验/配置错误在建立流之前以正常 JSON 响应返回（HTTP 4xx），
 * 建立流后上游或压缩失败走 error 事件。
 */
import { PassThrough } from 'node:stream';
import { sendStream } from 'h3';

interface ChatSendBody {
  conversationId?: unknown;
  content?: unknown;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  assertRateLimit(event, 'ai-chat', 60_000, 30);

  const body = await readJson<ChatSendBody>(event);
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content) apiError('消息内容不能为空', 400);
  assertLength(content, 20000, '消息');

  const config = getAiSettings();
  if (!config.apiKey) apiError('请先在站点设置中配置 AI API Key', 400);
  if (!config.model) apiError('请先在站点设置中配置 AI 模型 ID', 400);
  if (!config.baseUrl) apiError('请先在站点设置中配置 AI 请求地址', 400);

  let conversationId = Number(body.conversationId);
  if (!Number.isInteger(conversationId) || conversationId <= 0) conversationId = 0;
  let conversation = conversationId > 0 ? getConversation(conversationId) : null;
  if (conversationId > 0 && !conversation) notFound('对话不存在或已被删除');

  if (!conversation) {
    conversation = createConversation(makeConversationTitle(content), config.model);
    conversationId = conversation.id;
  }

  const userMessage = addMessage(conversationId, 'user', content);
  const title = ensureConversationTitle(conversationId, content);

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

  sendEvent({ type: 'start', conversationId, title, model: config.model, userMessageId: userMessage.id });

  void (async () => {
    let partialContent = '';
    let partialReasoning = '';
    try {
      const context = await buildChatContext(conversation, config, () => {
        sendEvent({ type: 'status', text: '上下文较长，正在自动压缩较早的对话…' });
      });
      sendEvent({ type: 'status', text: '' });
      if (context.compressed) sendEvent({ type: 'compressed', summary: context.summary });

      const result = await streamChatCompletion(config, context.messages, {
        signal: controller.signal,
        onDelta: (delta) => {
          if (delta.reasoning) {
            partialReasoning += delta.reasoning;
            sendEvent({ type: 'reasoning', content: delta.reasoning });
          }
          if (delta.content) {
            partialContent += delta.content;
            sendEvent({ type: 'content', content: delta.content });
          }
        },
      });

      if (!result.content.trim() && !result.reasoning.trim()) {
        throw new Error('模型未返回有效内容');
      }

      const saved = addMessage(conversationId, 'assistant', result.content, result.reasoning);
      sendEvent({
        type: 'done',
        conversationId,
        title,
        messageId: saved.id,
        content: result.content,
        reasoning: result.reasoning,
        compressed: context.compressed,
      });
    } catch (error: unknown) {
      if (partialContent || partialReasoning) {
        try {
          addMessage(conversationId, 'assistant', partialContent, partialReasoning);
        } catch {
          // 部分结果保存失败不影响通知客户端
        }
      }
      if (aborted) {
        sendEvent({ type: 'aborted', conversationId });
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
