/** /uploads/** 静态文件路由（旧默认前缀永久兼容，自定义前缀由 middleware 共用 serveUpload） */
export default defineEventHandler((event) => {
  return serveUpload(event, getRouterParam(event, 'path') || '');
});
