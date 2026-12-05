import { toInt } from './http';

/** 三类日志共用的查询参数 */
export interface LogQuery {
  page: number;
  pageSize: number;
  keyword: string;
  type: string;
  ip: string;
  startDate: string;
  endDate: string;
  status: string;
  success: string;
}

export function readLogQuery(query: Record<string, unknown>): LogQuery {
  return {
    page: Math.max(1, toInt(query.page, 1)),
    pageSize: Math.min(100, Math.max(1, toInt(query.pageSize, 20))),
    keyword: typeof query.keyword === 'string' ? query.keyword.trim() : '',
    type: typeof query.type === 'string' ? query.type : '',
    ip: typeof query.ip === 'string' ? query.ip.trim() : '',
    startDate: typeof query.startDate === 'string' ? query.startDate.trim() : '',
    endDate: typeof query.endDate === 'string' ? query.endDate.trim() : '',
    status: typeof query.status === 'string' ? query.status : '',
    success: typeof query.success === 'string' ? query.success : '',
  };
}

/** 构造时间区间条件，闭区间按整天处理 */
export function buildTimeRange(startDate: string, endDate: string): { sql: string; params: string[] } {
  const clauses: string[] = [];
  const params: string[] = [];

  if (startDate) {
    clauses.push('created_at >= ?');
    params.push(`${startDate} 00:00:00`);
  }
  if (endDate) {
    clauses.push('created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }

  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', params };
}
