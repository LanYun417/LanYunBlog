/**
 * AI 连通性测试：用请求体里的临时配置（未保存也可测）发一次最小请求。
 * 返回模型回复摘要与耗时，帮助用户在保存前确认配置可用。
 */
interface TestBody {
  apiKey?: unknown;
  model?: unknown;
  baseUrl?: unknown;
  fullUrl?: unknown;
  thinkingMode?: unknown;
  thinkingParam?: unknown;
  thinkingValue?: unknown;
  multimodal?: unknown;
}

/** 用测试输入覆盖已存配置（只覆盖传了的字段） */
function effectiveConfig(input: TestBody) {
  const saved = getAiSettings();
  const config = { ...saved };
  if (typeof input.apiKey === 'string' && input.apiKey.trim()) config.apiKey = input.apiKey.trim();
  if (typeof input.model === 'string' && input.model.trim()) config.model = input.model.trim();
  if (typeof input.baseUrl === 'string' && input.baseUrl.trim()) config.baseUrl = input.baseUrl.trim();
  if (typeof input.fullUrl === 'boolean') config.fullUrl = input.fullUrl;
  if (typeof input.thinkingMode === 'string') {
    const modes = ['none', 'chat_template_thinking_false', 'enable_thinking_false', 'reasoning_effort_low', 'custom'];
    if (modes.includes(input.thinkingMode)) {
      config.thinkingMode = input.thinkingMode as typeof config.thinkingMode;
    }
  }
  if (typeof input.thinkingParam === 'string') config.thinkingParam = input.thinkingParam.trim();
  if (typeof input.thinkingValue === 'string') config.thinkingValue = input.thinkingValue.trim();
  if (typeof input.multimodal === 'boolean') config.multimodal = input.multimodal;
  return config;
}

/** 与 generate.post.ts 相同的思考参数注入逻辑 */
function applyThinkingPayload(payload: Record<string, unknown>, config: ReturnType<typeof effectiveConfig>): void {
  switch (config.thinkingMode) {
    case 'chat_template_thinking_false':
      payload.chat_template_kwargs = { thinking: false };
      break;
    case 'enable_thinking_false':
      payload.enable_thinking = false;
      break;
    case 'reasoning_effort_low':
      payload.reasoning_effort = 'low';
      break;
    case 'custom': {
      const path = config.thinkingParam.trim();
      if (!path) return;
      let value: unknown = config.thinkingValue.trim();
      if (value === 'true') value = true;
      else if (value === 'false') value = false;
      else if (/^-?\d+(\.\d+)?$/.test(String(value))) value = Number(value);
      const keys = path.split('.');
      const lastKey = keys.pop();
      if (!lastKey) return;
      let node = payload;
      for (const key of keys) {
        if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
        node = node[key] as Record<string, unknown>;
      }
      node[lastKey] = value;
      break;
    }
    default:
      break;
  }
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);

  // 连通性测试会真实请求上游，计入同一限额，防止用测试接口绕过生成限流
  assertRateLimit(event, 'ai-generate', 60_000, 20);

  const body = await readBody<TestBody>(event);
  const config = effectiveConfig(body ?? {});

  if (!config.apiKey) {
    throw createError({ statusCode: 400, statusMessage: '请先填写 API Key（或先保存配置）' });
  }
  if (!config.model) {
    throw createError({ statusCode: 400, statusMessage: '请先填写模型 ID' });
  }
  if (!config.baseUrl) {
    throw createError({ statusCode: 400, statusMessage: '请先填写请求地址' });
  }

  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [{ role: 'user', content: '请回复：连接成功' }],
    stream: false,
    max_tokens: 32,
  };
  applyThinkingPayload(payload, config);

  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  const startedAt = Date.now();

  const send = (body: Record<string, unknown>): Promise<Response> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    return fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
  };

  let upstream = await send(payload).catch((error) => {
    throw createError({ statusCode: 502, statusMessage: `连接失败：${errorMessageOf(error)}` });
  });

  // 思考参数不被网关认时降级重试
  if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
    const retried = { ...payload };
    delete retried.chat_template_kwargs;
    delete retried.enable_thinking;
    delete retried.reasoning_effort;
    upstream = await send(retried).catch((error) => {
      throw createError({ statusCode: 502, statusMessage: `连接失败：${errorMessageOf(error)}` });
    });
  }

  const latencyMs = Date.now() - startedAt;

  if (!upstream.ok) {
    const detail = (await upstream.text().catch(() => '')).slice(0, 200);
    throw createError({
      statusCode: 502,
      statusMessage: `AI 服务返回 ${upstream.status}${detail ? `：${detail}` : ''}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null; reasoning_content?: string | null } }[];
  } | null;
  const message = json?.choices?.[0]?.message;
  const reply = (message?.content ?? message?.reasoning_content ?? '').toString().trim().slice(0, 60);

  return ok({
    latencyMs,
    model: config.model,
    endpoint,
    reply: reply || '（模型无文本输出，但接口连通正常）',
  });
});
