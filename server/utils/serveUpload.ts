/**
 * 上传文件的响应输出（读盘 + 沙箱 CSP + 强制下载防护）。
 * 供 /uploads/[...path] 路由与自定义前缀 middleware 共用。
 */
import { sendStream, type H3Event } from 'h3';
import { mimeOf, openUpload, resolveUploadPath } from './upload';

/** 下载侧需要对「可脚本化」类型加防护的类型清单（扩展名，小写无点） */
const SANDBOXED = new Set(['svg', 'html', 'htm', 'xhtml', 'xml']);
/** HTML/XML 有同源钓鱼面（伪造登录页），强制下载；SVG 常被正文内联，只禁脚本 */
const FORCE_DOWNLOAD = new Set(['html', 'htm', 'xhtml', 'xml']);

function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? '';
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
}

export function serveUpload(event: H3Event, relative: string): Promise<void> | void {
  const absolute = resolveUploadPath(relative);
  if (!absolute) return notFound('文件不存在');

  const mime = mimeOf(absolute);
  setHeader(event, 'Content-Type', mime);
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
  // SVG/HTML/XML 可内嵌脚本：直接访问 URL 时会在同源执行（存储型 XSS）。
  // 作为 <img> 引用不受影响，这里统一用沙箱 CSP 禁止脚本与外部资源；
  // HTML/XML 另有同源钓鱼面（伪造后台页面），额外强制下载。
  const extension = baseName(absolute);
  if (SANDBOXED.has(extension)) {
    setHeader(event, 'Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    if (FORCE_DOWNLOAD.has(extension)) {
      setHeader(event, 'Content-Disposition', 'attachment');
    }
  }
  return sendStream(event, openUpload(absolute));
}
