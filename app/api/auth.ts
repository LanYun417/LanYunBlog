/** 认证：登录 / 登出 / 会话 / 验证码 */
import { get, post } from './request';

export interface SessionResult {
  admin: boolean;
  /** 后台是否设置了访问密码；false 表示免密访问 */
  passwordRequired?: boolean;
}

export function loginApi(password: string, captchaId: string, captchaCode: string): Promise<{ ok: boolean }> {
  return post('/auth/login', { password, captchaId, captchaCode });
}

export function logoutApi(): Promise<{ ok: boolean }> {
  return post('/auth/logout');
}

export function sessionApi(): Promise<SessionResult> {
  return get('/auth/session');
}

export function captchaApi(): Promise<{ captchaId: string; image: string }> {
  return get('/public/captcha');
}
