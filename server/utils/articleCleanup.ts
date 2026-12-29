/**
 * 文章删除与关联资源清理。
 *
 * 删除文章时，同时清理其封面与正文中引用的上传图片/附件：
 * - 只删物理文件与 files 表记录；仍被其他文章/站点设置/相册/友链/对话引用的资源会保留；
 * - 支持单篇、多篇与全量清空共用同一套逻辑，避免各自漏删或误删。
 */
import { deleteUpload } from './upload';
import { uploadRelativeFromUrl, uploadUrlPrefixes } from './uploadPrefix';

interface ArticleAssetRow {
  id: number;
  cover: string;
  content: string;
}

/** 从文章内容里提取所有站内上传资源的相对路径（兼容自定义前缀与旧 /uploads/） */
function extractUploadPaths(cover: string, content: string): Set<string> {
  const found = new Set<string>();
  const prefixes = uploadUrlPrefixes().join('|');
  // 前面不能是域名字符或斜杠，避免把 https://example.com/uploads/... 当成本站资源
  const urlRe = new RegExp(`(?<![a-zA-Z0-9/])/(?:${prefixes})/[a-zA-Z0-9._~%:/-]+`, 'g');

  const collect = (url: string): void => {
    const relative = uploadRelativeFromUrl(url);
    if (relative) found.add(relative);
  };

  collect(cover);
  for (const match of content.matchAll(urlRe)) {
    collect(match[0]);
  }
  return found;
}

/** 检查某资源是否仍被「待删除文章之外」的内容引用 */
function isReferencedElsewhere(relative: string): boolean {
  const db = useDb();
  const needle = `%/${relative}%`;
  const checks: Array<[string, string]> = [
    ['articles', 'cover LIKE ? OR content LIKE ?'],
    ['settings', 'value LIKE ?'],
    ['photos', 'url LIKE ?'],
    ['albums', 'cover LIKE ?'],
    ['links', 'avatar LIKE ?'],
    ['chat_messages', 'attachments LIKE ? OR content LIKE ?'],
  ];
  for (const [table, clause] of checks) {
    const params = clause.split(' OR ').map(() => needle);
    const row = db.prepare(`SELECT 1 FROM ${table} WHERE ${clause} LIMIT 1`).get(...params);
    if (row) return true;
  }
  return false;
}

/**
 * 删除指定文章及其独占的上传资源。
 * 返回 { deleted: 实际删除文章数, removedFiles: 实际删除文件数 }。
 */
export function deleteArticlesWithAssets(ids: number[]): { deleted: number; removedFiles: number } {
  const uniqueIds = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))];
  if (!uniqueIds.length) return { deleted: 0, removedFiles: 0 };

  const db = useDb();
  const placeholders = uniqueIds.map(() => '?').join(',');
  const articles = db
    .prepare(`SELECT id, cover, content FROM articles WHERE id IN (${placeholders})`)
    .all(...uniqueIds) as unknown as ArticleAssetRow[];
  if (!articles.length) return { deleted: 0, removedFiles: 0 };

  // 先汇总所有待删文章引用的资源，再删文章，最后统一判定引用避免同批文章互相误判
  const candidates = new Set<string>();
  for (const article of articles) {
    for (const path of extractUploadPaths(article.cover, article.content)) candidates.add(path);
  }

  const removable: string[] = [];
  db.exec('BEGIN');
  try {
    const deleted = Number(
      db.prepare(`DELETE FROM articles WHERE id IN (${placeholders})`).run(...uniqueIds).changes ?? 0,
    );
    for (const relative of candidates) {
      if (isReferencedElsewhere(relative)) continue;
      removable.push(relative);
      db.prepare('DELETE FROM files WHERE path = ?').run(relative);
    }
    db.exec('COMMIT');
    // 物理文件在数据库事务成功后删除，避免事务回滚导致文件已丢失
    for (const relative of removable) deleteUpload(relative);
    return { deleted, removedFiles: removable.length };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
