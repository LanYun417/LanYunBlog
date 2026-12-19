/**
 * 把历史上传的文章封面统一迁移为 WebP。
 *
 * 扫描 files 表中 cover/ 目录下非 WebP 的图片，用 sharp 转码后按内容哈希重命名，
 * 同时更新 files 记录与 articles.cover 引用。可重复执行。
 *
 * 用法：node scripts/migrate-covers-webp.mjs
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';

const dataDir = resolve(process.env.NUXT_DATA_DIR ?? 'data');
const db = new DatabaseSync(join(dataDir, 'lyblog.db'));
const rows = db
  .prepare("SELECT id, name, path, url, hash, mime, size FROM files WHERE path LIKE 'cover/%' AND mime <> 'image/webp'")
  .all();

let migrated = 0;
for (const row of rows) {
  const absolute = join(dataDir, 'uploads', row.path);
  if (!existsSync(absolute)) continue;
  try {
    const original = readFileSync(absolute);
    const webp = await sharp(original, { animated: false }).webp({ quality: 82 }).toBuffer();
    const digest = createHash('sha1').update(webp).digest('hex');
    const relative = `cover/${digest}.webp`;
    const target = join(dataDir, 'uploads', relative);
    writeFileSync(target, webp);
    const url = `/uploads/${relative}`;

    db.prepare('UPDATE files SET path = ?, url = ?, hash = ?, mime = ?, size = ? WHERE id = ?').run(
      relative,
      url,
      digest,
      'image/webp',
      webp.length,
      row.id,
    );
    db.prepare('UPDATE articles SET cover = ? WHERE cover = ?').run(url, row.url);
    if (absolute !== target) {
      try {
        unlinkSync(absolute);
      } catch {
        /* 旧文件删除失败不影响迁移 */
      }
    }
    migrated += 1;
    console.log(`migrated: ${row.path} -> ${relative}`);
  } catch (error) {
    console.warn(`skip ${row.path}: ${error.message}`);
  }
}

console.log(`done, migrated ${migrated} cover(s)`);
db.close();
