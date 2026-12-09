/** 统一响应体：与 server/utils/response.ts 中的定义保持一致（前后端共用） */
export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T | null;
}
