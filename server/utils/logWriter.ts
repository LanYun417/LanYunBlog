import type { H3Event } from 'h3';
import { getClientIp, lookupLocation } from './log';

/** 日志写入失败不能影响主流程，因此全部静默处理 */

export interface RequestLogInput {
  method: string;
  path: string;
  status: number;
  duration: number;
  size: number;
  ua: string;
  ip: string;
  location: string;
  isp: string;
}

export function writeRequestLog(input: RequestLogInput): void {
  try {
    useDb()
      .prepare(
        `INSERT INTO request_logs (method, path, status, duration, ip, location, isp, ua, size)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.method,
        input.path,
        input.status,
        input.duration,
        input.ip,
        input.location,
        input.isp,
        input.ua.slice(0, 400),
        input.size,
      );
  } catch {
    // 日志写入失败不影响请求
  }
}

export interface LoginLogInput {
  success: boolean;
  ip: string;
  location: string;
  isp: string;
  ua: string;
  reason: string;
}

export function writeLoginLog(input: LoginLogInput): void {
  try {
    useDb()
      .prepare(
        `INSERT INTO login_logs (success, ip, location, isp, ua, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(input.success ? 1 : 0, input.ip, input.location, input.isp, input.ua.slice(0, 400), input.reason);
  } catch {
    // 日志写入失败不影响登录
  }
}

export interface OperationLogInput {
  action: string;
  target: string;
  method: string;
  path: string;
  status: number;
  ip: string;
  location: string;
  isp: string;
  ua: string;
  detail: string;
}

export function writeOperationLog(input: OperationLogInput): void {
  try {
    useDb()
      .prepare(
        `INSERT INTO operation_logs (action, target, method, path, status, ip, location, isp, ua, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.action,
        input.target,
        input.method,
        input.path,
        input.status,
        input.ip,
        input.location,
        input.isp,
        input.ua.slice(0, 400),
        input.detail.slice(0, 2000),
      );
  } catch {
    // 日志写入失败不影响业务
  }
}

/** 从请求事件中提取 IP、UA 与归属地，归属地查询是异步的 */
export async function describeRequest(event: H3Event): Promise<{
  ip: string;
  location: string;
  isp: string;
  ua: string;
}> {
  const ip = getClientIp(event);
  const ua = getHeader(event, 'user-agent') ?? '';
  const geo = await lookupLocation(ip);
  return { ip, location: geo.location, isp: geo.isp, ua };
}

/** 记录一次登录尝试（成功或失败） */
export async function logLoginAttempt(event: H3Event, success: boolean, reason: string): Promise<void> {
  const { ip, location, isp, ua } = await describeRequest(event);
  writeLoginLog({ success, ip, location, isp, ua, reason });
}
