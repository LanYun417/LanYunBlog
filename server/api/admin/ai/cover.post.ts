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
  /** 当前表单正在使用的旧封面 URL，重新生成时用于清理上一张，避免占用空间 */
  previousUrl?: unknown;
  /** 正在编辑的文章 id（新建时为空），用于判断旧封面是否仅被当前文章引用 */
  articleId?: unknown;
}

const MAX_CONTENT = 6000;
const MAX_PROMPT = 800;
const TEXT_TIMEOUT = 30_000;
const IMAGE_TIMEOUT = 180_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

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
    const detail = await upstream.text().catch(() => '');
    throw createError({
      statusCode: 502,
      statusMessage: `文本模型：${describeUpstreamError(upstream.status, detail)}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | null; reasoning_content?: string | null } }>;
  } | null;
  const message = json?.choices?.[0]?.message;
  let raw = message?.content ?? '';
  let prompt = cleanPrompt(raw);

  // 模型仍在思考模式（content 为空，正文都进了 reasoning_content）：
  // 用 Nemotron 系明确关闭思考的参数自动补试一次
  if (!prompt && message?.reasoning_content) {
    const forced = await send(forceThinkingOffPayload(payload)).catch(() => null);
    if (forced?.ok) {
      const forcedJson = (await forced.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      } | null;
      raw = forcedJson?.choices?.[0]?.message?.content ?? '';
      prompt = cleanPrompt(raw);
    }
  }

  if (!prompt) {
    throw createError({
      statusCode: 502,
      statusMessage:
        '文本模型未返回有效的生图提示词（若为思考型模型，请在 AI 设置中选择「关闭思考（NVIDIA Nemotron）」后重试）',
    });
  }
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
    const detail = await upstream.text().catch(() => '');
    throw createError({
      statusCode: 502,
      statusMessage: `生图服务：${describeUpstreamError(upstream.status, detail)}`,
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

/**
 * 重新生成成功后清理上一张 AI 封面，避免反复生成在库里堆积无用文件。
 * 仅删除 /uploads/cover/ 下、不被其他文章引用的旧封面；
 * 若旧封面正被当前编辑的文章引用则同步替换文章记录，避免出现坏链。
 */
function cleanupPreviousCover(previousUrl: string, newUrl: string, articleId: number | null): void {
  if (!previousUrl || previousUrl === newUrl) return;
  const prefixes = uploadUrlPrefixes().join('|');
  const match = new RegExp(`^/(?:${prefixes})/(cover/[a-zA-Z0-9._-]+\\.webp)$`).exec(previousUrl);
  if (!match || !match[1]) return;
  const relative = match[1];

  const db = useDb();
  const refs = db.prepare('SELECT id FROM articles WHERE cover = ?').all(previousUrl) as Array<{ id: number }>;
  // 还有其他文章在用：保留，避免破坏其内容
  if (refs.some((row) => row.id !== articleId)) return;
  // 仅当前文章引用：把文章记录切到新封面，防止删文件后产生坏链
  if (articleId && refs.length) {
    db.prepare('UPDATE articles SET cover = ? WHERE id = ?').run(newUrl, articleId);
  }

  deleteUpload(relative);
  db.prepare('DELETE FROM files WHERE path = ?').run(relative);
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

  const previousUrl = typeof body.previousUrl === 'string' ? body.previousUrl.trim() : '';
  const articleId = Number(body.articleId);
  cleanupPreviousCover(previousUrl, file.url, Number.isInteger(articleId) && articleId > 0 ? articleId : null);

  return ok({ url: file.url, prompt });
});
