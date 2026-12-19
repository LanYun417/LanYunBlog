/**
 * 打包后自动补齐归属地数据文件。
 *
 * ip2region 的 xdb 数据文件不入仓库（约 48MB），但部署时缺少它会导致
 * 公网 IP 归属地全部显示「未知」。本脚本在 `pnpm build` 后运行：
 *   - 本地 `data/geo/ip2region_v4.xdb` / `ip2region_v6.xdb` 存在 → 拷贝到
 *     `.output/server/data/geo/`，随打包产物一起部署；
 *   - 本地也不存在 → 保持 `server/plugins/geo-init.ts` 的运行时降级逻辑，
 *     启动时打警告并继续运行，不影响站点。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.cwd());
const sourceDir = join(root, 'data', 'geo');
const outputDir = join(root, '.output', 'server', 'data', 'geo');

if (!existsSync(sourceDir)) {
  console.warn(`[geo] 本地缺少 ${sourceDir}，打包产物将不包含 xdb，部署后归属地为「未知」`);
  process.exit(0);
}

mkdirSync(outputDir, { recursive: true });
let copied = 0;
for (const name of readdirSync(sourceDir)) {
  if (!name.endsWith('.xdb')) continue;
  const source = join(sourceDir, name);
  if (!statSync(source).isFile() || statSync(source).size <= 1024) continue;
  copyFileSync(source, join(outputDir, name));
  copied += 1;
  console.log(`[geo] 已拷贝 ${name} -> ${outputDir}`);
}

if (!copied) console.warn('[geo] data/geo 下没有可用的 xdb 文件');
