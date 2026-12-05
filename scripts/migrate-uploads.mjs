/**
 * 一次性迁移：上传目录结构化。
 *
 * 旧结构：data/uploads/{YYYYMM}/{sha1}.ext
 * 新结构：data/uploads/{purpose}/{sha1}.ext（purpose ∈ avatar/cover/content/site/link/album/file）
 *
 * 归属按「引用处」推断：作者头像 / 文章封面 / 正文插图 / 站点资源 / 友链头像 /
 * 相册图 / 文件管理，未引用的通用上传归 file。
 * 迁移同时改写所有引用：settings(JSON)、links.avatar、albums.cover、photos.url、
 * articles.cover、articles.content（正文 img src）、files 表。
 *
 * 可重复执行：旧目录不存在时直接退出；目标文件已存在视为已迁移。
 * 用法：node scripts/migrate-uploads.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DB_PATH = 'data/lyblog.db';
const UPLOADS_DIR = 'data/uploads';

const db = new DatabaseSync(DB_PATH);

/** 旧 URL → 用途（先来先到，具体引用优先于 files 表的兜底） */
const purposeByPath = new Map();

function markPath(uploadPath, purpose) {
  if (!uploadPath || typeof uploadPath !== 'string') return;
  if (!uploadPath.startsWith('/uploads/')) return;
  const rel = uploadPath.replace(/^\/uploads\//, '');
  if (!purposeByPath.has(rel)) purposeByPath.set(rel, purpose);
}

function collectReferences() {
  // settings：站点资源（logo/favicon/banner）与作者头像，顺带覆盖 globalCss 等字段
  for (const key of ['site', 'author']) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row?.value) continue;
    const parsed = JSON.parse(row.value);
    const walk = (value) => {
      if (typeof value === 'string') markPath(value, key === 'author' ? 'avatar' : 'site');
      else if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(parsed);
  }

  for (const row of db.prepare('SELECT avatar FROM links').all()) markPath(row.avatar, 'link');
  for (const row of db.prepare('SELECT cover FROM albums').all()) markPath(row.cover, 'album');
  for (const row of db.prepare('SELECT url FROM photos').all()) markPath(row.url, 'album');
  for (const row of db.prepare('SELECT id, cover, content FROM articles').all()) {
    markPath(row.cover, 'cover');
    for (const src of row.content?.match(/\/uploads\/[^"'\s)]+/g) ?? []) markPath(src, 'content');
  }

  // files 表兜底：没有被任何内容引用的上传归入通用目录
  for (const row of db.prepare('SELECT path FROM files').all()) markPath(`/uploads/${row.path}`, 'file');
}

/** 把旧 URL 全局改写为新 URL（数据库与正文 HTML 同步） */
function rewriteReferences(oldUrl, newUrl) {
  if (oldUrl === newUrl) return;

  db.prepare('UPDATE files SET path = ?, url = ? WHERE path = ?').run(
    newUrl.replace(/^\/uploads\//, ''),
    newUrl,
    oldUrl.replace(/^\/uploads\//, ''),
  );

  for (const key of ['site', 'author']) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row?.value) continue;
    const replaced = row.value.split(oldUrl).join(newUrl);
    if (replaced !== row.value) {
      db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(replaced, key);
    }
  }

  db.prepare('UPDATE links SET avatar = ? WHERE avatar = ?').run(newUrl, oldUrl);
  db.prepare('UPDATE albums SET cover = ? WHERE cover = ?').run(newUrl, oldUrl);
  db.prepare('UPDATE photos SET url = ? WHERE url = ?').run(newUrl, oldUrl);
  db.prepare('UPDATE articles SET cover = ? WHERE cover = ?').run(newUrl, oldUrl);
  db.prepare('UPDATE articles SET content = REPLACE(content, ?, ?) WHERE content LIKE ?').run(
    oldUrl,
    newUrl,
    `%${oldUrl}%`,
  );
}

function main() {
  if (!existsSync(DB_PATH)) {
    console.error(`找不到数据库：${DB_PATH}（请在项目根目录执行）`);
    process.exit(1);
  }
  if (!existsSync(UPLOADS_DIR)) {
    console.log('没有 uploads 目录，无需迁移');
    return;
  }

  collectReferences();

  // 旧结构 = 6 位年月命名的目录
  const monthDirs = readdirSync(UPLOADS_DIR).filter(
    (name) => /^\d{6}$/.test(name) && statSync(join(UPLOADS_DIR, name)).isDirectory(),
  );
  if (!monthDirs.length) {
    console.log('没有发现旧结构目录（{YYYYMM}），无需迁移');
    return;
  }

  const moved = [];
  const conflicts = [];

  for (const dir of monthDirs) {
    for (const name of readdirSync(join(UPLOADS_DIR, dir))) {
      const oldRel = `${dir}/${name}`;
      const purpose = purposeByPath.get(oldRel) ?? 'file';
      const newRel = `${purpose}/${name}`;
      const oldAbs = join(UPLOADS_DIR, oldRel);
      const newAbs = join(UPLOADS_DIR, newRel);

      mkdirSync(join(UPLOADS_DIR, purpose), { recursive: true });
      if (existsSync(newAbs)) {
        conflicts.push(`${oldRel} → ${newRel}（目标已存在，内容哈希同名，跳过搬移）`);
      } else {
        renameSync(oldAbs, newAbs);
        moved.push(`${oldRel} → ${newRel}`);
      }

      rewriteReferences(`/uploads/${oldRel}`, `/uploads/${newRel}`);
    }

    // 清空空目录
    try {
      if (readdirSync(join(UPLOADS_DIR, dir)).length === 0) rmdirSync(join(UPLOADS_DIR, dir));
    } catch {
      // 目录非空（有未处理项）时保留
    }
  }

  // 自检：数据库与磁盘不应再有旧结构引用/文件
  const leftoverRefs = [];
  for (const table of ['files']) {
    for (const row of db.prepare(`SELECT path FROM ${table}`).all()) {
      if (/^\d{6}\//.test(row.path)) leftoverRefs.push(`${table}: ${row.path}`);
    }
  }
  for (const row of db.prepare('SELECT id, cover, content FROM articles').all()) {
    for (const value of [row.cover ?? '', row.content ?? '']) {
      for (const src of value.match(/\/uploads\/\d{6}\//g) ?? []) leftoverRefs.push(`article ${row.id}: ${src}`);
    }
  }

  console.log(`迁移完成：搬移 ${moved.length} 个文件`);
  moved.forEach((line) => console.log(`  ${line}`));
  if (conflicts.length) {
    console.log(`跳过 ${conflicts.length} 个：`);
    conflicts.forEach((line) => console.log(`  ${line}`));
  }
  if (leftoverRefs.length) {
    console.error(`仍有旧结构引用 ${leftoverRefs.length} 处：`);
    leftoverRefs.forEach((line) => console.error(`  ${line}`));
    process.exit(2);
  }
  console.log('自检通过：无残留旧结构引用');
}

main();
