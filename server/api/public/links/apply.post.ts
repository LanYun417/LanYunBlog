import type { H3Event } from 'h3';

/** 友链申请：公开提交，验证码校验通过后以「待审核」（visible=0）入库 */
interface ApplyInput {
  name?: string;
  url?: string;
  description?: string;
  email?: string;
  captchaId?: string;
  captchaCode?: string;
}

/** 同 IP 简单频率限制：10 分钟内最多 5 次申请 */
const attempts = new Map<string, number[]>();

function assertNotRateLimited(event: H3Event): void {
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown';
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter((time) => now - time < 10 * 60 * 1000);
  if (recent.length >= 5) {
    throw createError({ statusCode: 429, statusMessage: '申请过于频繁，请稍后再试' });
  }
  recent.push(now);
  attempts.set(ip, recent);
}

export default defineEventHandler(async (event) => {
  assertNotRateLimited(event);

  const body = await readJson<ApplyInput>(event);
  if (!verifyCaptcha(body.captchaId, body.captchaCode)) {
    throw createError({ statusCode: 400, statusMessage: '验证码错误或已过期' });
  }

  const name = toStr(body.name);
  const url = toStr(body.url);
  const description = toStr(body.description);
  const email = toStr(body.email);

  if (!name) throw createError({ statusCode: 400, statusMessage: '站点名称不能为空' });
  assertLength(name, 40, '站点名称');
  if (!/^https?:\/\/\S+\.\S+/i.test(url)) {
    throw createError({ statusCode: 400, statusMessage: '请填写有效的 http(s) 网址' });
  }
  assertLength(url, 300, '站点链接');
  assertLength(description, 100, '站点描述');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError({ statusCode: 400, statusMessage: '邮箱格式不正确' });
  }

  const db = useDb();
  const exists = db.prepare('SELECT id FROM links WHERE url = ?').get(url);
  if (exists) throw createError({ statusCode: 409, statusMessage: '该网址已在友链列表中' });

  // 邮箱写进 description 尾部，便于管理员审核时联系（后台可见、前台不展示）
  const note = email ? `${description}${description ? ' · ' : ''}联系邮箱：${email}` : description;
  db.prepare(
    'INSERT INTO links (name, url, avatar, description, sort, visible) VALUES (?, ?, ?, ?, 0, 0)',
  ).run(name, url, '', note);

  return { ok: true, message: '申请已提交，等待站长审核' };
});
