/** 一键为所有未设置颜色的标签自动分配颜色（尽量分散，幂等：只补空的） */
import { assignTagColors } from '#shared/utils/tagColor';

export default defineEventHandler((event) => {
  requireAdmin(event);
  const db = useDb();
  const empty = db.prepare("SELECT id, name FROM tags WHERE color = '' OR color IS NULL").all() as Array<{
    id: number;
    name: string;
  }>;
  if (!empty.length) return ok({ updated: 0 });

  const assigned = assignTagColors(empty.map((item) => item.name));
  const update = db.prepare('UPDATE tags SET color = ? WHERE id = ?');
  db.exec('BEGIN');
  try {
    for (const item of empty) update.run(assigned.get(item.name) ?? '', item.id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return ok({ updated: empty.length });
});
