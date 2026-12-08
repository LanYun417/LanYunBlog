import { defineEventHandler } from 'h3';

import { getClientIp, lookupLocation } from '../utils/log';

import { writeOperationLog } from '../utils/logWriter';

/** 资源名映射：路径片段 → 中文资源名 */

const RESOURCE_NAMES: Record<string, string> = {
  articles: '文章',

  categories: '分类',

  tags: '标签',

  links: '友链',

  albums: '相册',

  photos: '照片',

  files: '文件',

  settings: '站点设置',

  upload: '文件上传',
};

/** 从请求路径推导中文动作描述，例如 /api/admin/articles/12 → 删除文章 #12 */

function describeAction(method: string, path: string): { action: string; target: string } {
  const clean = path.replace(/^\/api\/admin\/?/, '').split('?')[0] ?? '';

  const segments = clean.split('/').filter(Boolean);

  const resource = RESOURCE_NAMES[segments[0] ?? ''] ?? segments[0] ?? '资源';

  const id = segments[1] && /^\d+$/.test(segments[1]) ? segments[1] : '';

  const verb =
    method === 'POST'
      ? '新增'
      : method === 'PUT' || method === 'PATCH'
        ? '修改'
        : method === 'DELETE'
          ? '删除'
          : '访问';

  const action = `${verb}${resource}`;

  return { action, target: id ? `#${id}` : resource };
}

/**



 * 后台写操作日志：记录所有 /api/admin 下的增删改，作为管理员操作审计。



 * 读取类请求由请求日志覆盖，这里只关心写操作。



 */

export default defineEventHandler((event) => {
  const method = event.method.toUpperCase();

  const path = event.path ?? '';

  if (!path.startsWith('/api/admin') || method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return;
  }

  const ip = getClientIp(event);

  const ua = getHeader(event, 'user-agent') ?? '';

  const { action, target } = describeAction(method, path);

  event.node.res.once('finish', () => {
    const status = event.node.res.statusCode;

    void lookupLocation(ip)
      .then((geo) => {
        writeOperationLog({
          action,

          target,

          method,

          path,

          status,

          ip,

          location: geo.location,

          isp: geo.isp,

          ua,

          detail: status >= 400 ? `操作失败（HTTP ${status}）` : '操作成功',
        });
      })

      .catch(() => {
        writeOperationLog({
          action,

          target,

          method,

          path,

          status,

          ip,

          location: '',

          isp: '',

          ua,

          detail: status >= 400 ? `操作失败（HTTP ${status}）` : '操作成功',
        });
      });
  });
});
