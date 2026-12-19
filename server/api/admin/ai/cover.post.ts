/**
 * AI 生成文章封面。
 *
 * 流程：文本模型根据标题/正文写一段生图提示词 → Agnes Image 2.5 Flash 出图
 * → 下载/解码 → sharp 裁成 1600×900 WebP → 存入 uploads/cover。
 */
import sharp from 'sharp';

interface CoverBody {
  title?: unknown;
  content?: unknown;
}

const MAX_CONTENT = 6000;
const MAX_PROMPT = 800;
const TEXT_TIMEOUT = 30_000;
const IMAGE_TIMEOUT = 180_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

function applyThinkingPayload(payload: Record<string, unknown>, settings: ReturnType<typeof getAiSettings>): void {
  switch (settings.thinkingMode) {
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
      const path = settings.thinkingParam.trim();
      if (!path) return;
      let value: unknown = settings.thinkingValue.trim();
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

function cleanPrompt(raw: string): string {
  let text = raw.trim();
  text = text
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  text = text.replace(/^["'「『]|["'」』]$/g, '').trim();
  return text.replace(/\s+/g, ' ').slice(0, MAX_PROMPT);
}

async function generateImagePrompt(title: string, plainContent: string): Promise<string> {
  const config = getAiSettings();
  if (!config.apiKey) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置文本模型 API Key' });
  if (!config.model) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置文本模型 ID' });
  if (!config.baseUrl) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置文本模型地址' });

  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [
      {
        role: 'system',
        content: [
          '你是博客封面视觉提示词生成器。根据文章标题与正文，写一段适合 16:9 横版文章封面的中文文生图提示词。',
          '结构：[主体] + [场景/环境] + [风格] + [光照] + [构图] + [质量要求]。',
          '要求：画面干净、有设计感、留出可放标题的呼吸空间；不要出现任何文字、字母、水印、logo；只输出提示词本身，不要解释或引号。',
        ].join(' '),
      },
      {
        role: 'user',
        content: `标题：${title}\n正文摘要：\n${plainContent.slice(0, MAX_CONTENT)}\n\n请只输出生图提示词：`,
      },
    ],
    stream: false,
    max_tokens: config.maxOutputTokens ?? 512,
  };
  if (typeof config.temperature === 'number') payload.temperature = config.temperature;
  if (typeof config.topP === 'number') payload.top_p = config.topP;
  applyThinkingPayload(payload, config);

  const send = (body: Record<string, unknown>): Promise<Response> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TEXT_TIMEOUT);
    return fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
  };

  let upstream = await send(payload).catch((error) => {
    throw createError({ statusCode: 502, statusMessage: `文本模型连接失败：${errorMessageOf(error)}` });
  });

  if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
    await upstream.text().catch(() => '');
    const retried = { ...payload };
    delete retried.chat_template_kwargs;
    delete retried.enable_thinking;
    delete retried.reasoning_effort;
    upstream = await send(retried).catch((error) => {
      throw createError({ statusCode: 502, statusMessage: `文本模型连接失败：${errorMessageOf(error)}` });
    });
  }

  if (!upstream.ok) {
    const detail = (await upstream.text().catch(() => '')).slice(0, 300);
    throw createError({
      statusCode: 502,
      statusMessage: `文本模型返回 ${upstream.status}${detail ? `：${detail}` : ''}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  } | null;
  const raw = json?.choices?.[0]?.message?.content ?? '';
  const prompt = cleanPrompt(raw);
  if (!prompt) throw createError({ statusCode: 502, statusMessage: '文本模型未返回有效的生图提示词' });
  return prompt;
}

async function generateImage(prompt: string): Promise<Buffer> {
  const config = getAiSettings();
  if (!config.imageApiKey) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图 API Key' });
  if (!config.imageBaseUrl) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图地址' });
  if (!config.imageModel) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图模型' });

  const base = config.imageBaseUrl.replace(/\/+$/, '');
  const endpoint = /\/images\/generations$/.test(base) ? base : `${base}/images/generations`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), IMAGE_TIMEOUT);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.imageApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.imageModel,
        prompt,
        size: config.imageSize,
        ratio: config.imageRatio,
        extra_body: { response_format: 'url' },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw createError({ statusCode: 502, statusMessage: `生图服务连接失败：${errorMessageOf(error)}` });
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    const detail = (await upstream.text().catch(() => '')).slice(0, 300);
    throw createError({
      statusCode: 502,
      statusMessage: `生图服务返回 ${upstream.status}${detail ? `：${detail}` : ''}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as {
    data?: Array<{ url?: string | null; b64_json?: string | null }>;
  } | null;
  const item = json?.data?.[0];
  if (item?.b64_json) {
    const buffer = Buffer.from(item.b64_json, 'base64');
    if (!buffer.length) throw createError({ statusCode: 502, statusMessage: '生图服务返回了空的图片数据' });
    return buffer;
  }
  if (!item?.url) throw createError({ statusCode: 502, statusMessage: '生图服务未返回图片地址或数据' });

  const imageController = new AbortController();
  const imageTimeout = setTimeout(() => imageController.abort(), 60_000);
  try {
    const download = await fetch(item.url, { signal: imageController.signal });
    if (!download.ok) {
      throw createError({ statusCode: 502, statusMessage: `下载生成图片失败：HTTP ${download.status}` });
    }
    const buffer = Buffer.from(await download.arrayBuffer());
    if (!buffer.length) throw createError({ statusCode: 502, statusMessage: '下载到的图片为空' });
    if (buffer.length > MAX_IMAGE_BYTES) throw createError({ statusCode: 502, statusMessage: '生成的图片体积过大' });
    return buffer;
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error;
    throw createError({ statusCode: 502, statusMessage: `下载生成图片失败：${errorMessageOf(error)}` });
  } finally {
    clearTimeout(imageTimeout);
  }
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  assertRateLimit(event, 'ai-cover', 60_000, 5);

  const body = await readBody<CoverBody>(event);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!title) throw createError({ statusCode: 400, statusMessage: '请先填写文章标题' });
  if (!content) throw createError({ statusCode: 400, statusMessage: '请先填写文章正文，AI 才能根据内容生成封面' });

  const plainContent = content
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plainContent) throw createError({ statusCode: 400, statusMessage: '文章正文为空，无法生成封面' });

  const config = getAiSettings();
  if (!config.imageApiKey) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图 API Key' });
  if (!config.imageBaseUrl) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图地址' });
  if (!config.imageModel) throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置生图模型' });

  const prompt = await generateImagePrompt(title, plainContent);
  const image = await generateImage(prompt);

  let webp: Buffer;
  try {
    webp = await sharp(image, { animated: false })
      .resize({ width: 1600, height: 900, fit: 'cover' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    throw createError({ statusCode: 502, statusMessage: `生成图片无法转为 WebP：${errorMessageOf(error)}` });
  }

  const file = await saveUpload(
    { filename: 'ai-cover.webp', type: 'image/webp', data: webp },
    'cover',
    'ai-cover.webp',
  );

  return ok({ url: file.url, prompt });
});
