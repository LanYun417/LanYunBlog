/**
 * 列表缩略图地址：给站内图片地址追加 `?scale=` 参数（0.1~1），
 * 服务端按比例生成 WebP 缩略图；外链、data/blob、已有 scale 参数的地址原样返回。
 */
export function thumbUrl(url: string | undefined | null, scale: number): string {
  if (!url) return '';
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  if (/([?&])(scale|w)=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}scale=${scale}`;
}

/**
 * 按目标显示宽度请求缩略图：`?w=640` 表示输出宽度 640px（等比缩放、不放大）。
 * 相比 `?scale=` 按原图比例缩放，按宽度请求对大小不一的原图更稳：
 * 小图不会被缩糊，几千像素的大图也不会生成远超显示尺寸的位图。
 */
export function thumbUrlWidth(url: string | undefined | null, width: number): string {
  if (!url) return '';
  const target = Math.round(width);
  if (!Number.isFinite(target) || target < 16) return url;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  if (/([?&])(scale|w)=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}w=${target}`;
}
