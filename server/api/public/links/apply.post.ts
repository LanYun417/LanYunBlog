import type { H3Event } from 'h3';

/** 友链申请：公开提交，验证码校验通过后以「待审核」（visible=0）入库 */
interface ApplyInput {
  name?: string;
  url?: string;
  avatar?: string;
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
    throw apiError('申请过于频繁，请稍后再试', 429);
  }
  recent.push(now);
  attempts.set(ip, recent);
}

export default defineEventHandler(async (event) => {
  assertNotRateLimited(event);

  const body = await readJson<ApplyInput>(event);
  if (!verifyCaptcha(body.captchaId, body.captchaCode)) {
    throw apiError('验证码错误或已过期', 400);
  }

  const name = toStr(body.name);
  const url = toStr(body.url);
  const avatar = toStr(body.avatar);
  const description = toStr(body.description);
  const email = toStr(body.email);

  if (!name) throw apiError('站点名称不能为空', 400);
  assertLength(name, 40, '站点名称');
  if (!/^https?:\/\/\S+\.\S+/i.test(url)) {
    throw apiError('请填写有效的 http(s) 网址', 400);
  }
  assertLength(url, 300, '站点链接');
  // 图标链接选填：留空即可，填了必须是 http(s) 图片地址，防止 javascript: 等危险协议
  if (avatar && !/^https?:\/\/\S+/i.test(avatar)) {
    throw apiError('图标链接必须以 http(s):// 开头', 400);
  }
  assertLength(avatar, 300, '图标链接');
  assertLength(description, 100, '站点描述');
  // 邮箱必填且必须可联系：站长审核通过后据此主动发邮件，7 天未回复视为放弃
  if (!email) throw apiError('联系邮箱不能为空', 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw apiError('邮箱格式不正确', 400);
  }
  assertLength(email, 120, '联系邮箱');

  const db = useDb();
  const exists = db.prepare('SELECT id FROM links WHERE url = ?').get(url);
  if (exists) throw apiError('该网址已在友链列表中', 409);

  // 邮箱独立存入 email 列（仅后台可见），不再拼进 description（避免前台泄露）
  db.prepare(
    'INSERT INTO links (name, url, avatar, description, email, sort, visible) VALUES (?, ?, ?, ?, ?, 0, 0)',
  ).run(name, url, avatar, description, email);

  return ok({ ok: true, message: '申请已提交，等待站长审核' });
});
