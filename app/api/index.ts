/**
 * 前端统一 API 入口（参照 zyf/saf-web 的 src/api/index.ts）。
 *
 * 业务代码统一从这里导入函数，不再直接写 $fetch('/api/...')：
 *   import { useArticlesApi, deleteArticleApi } from '~/api';
 *
 * 底层 request.ts 负责：拼 /api 前缀、HTTP 方法、解包 { code, message, data } 信封。
 */
export * from './request';
export * from './auth';
export * from './site';
export * from './article';
export * from './category';
export * from './link';
export * from './album';
export * from './file';
export * from './log';
export * from './dashboard';
export * from './analytics';
export * from './ai';
export * from './chat';
export * from './menu';
