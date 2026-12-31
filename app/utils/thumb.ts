/**
 * 列表缩略图地址：给站内图片地址追加 `?scale=` 参数（0.1~1），
 * 服务端按比例生成 WebP 缩略图；外链、data/blob、已有 scale 参数的地址原样返回。
 */
export function thumbUrl(url: string | undefined | null, scale: number): string {
  if (!url) return '';
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  if (/([?&])scale=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}scale=${scale}`;
}
