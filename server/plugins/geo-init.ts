/**
 * 归属地库就绪检查。
 *
 * ip2region.js 只提供代码，xdb 数据文件需单独提供。为了部署省心，
 * 这里在启动时按顺序尝试：
 *   1. data/geo/ip2region_v4.xdb 已存在 → 直接用
 *   2. 从官方 ip2region 包（若刚好是依赖）里拷贝到 data/geo
 *   3. 都没有 → 打警告，公网 IP 归属地显示「未知」（不影响站点运行）
 *
 * 数据文件约 48MB（v4 11MB + v6 37MB），不入仓库，由本插件在首次启动时补齐。
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { warmupGeo } from '../utils/geo';

const FILES = ['ip2region_v4.xdb', 'ip2region_v6.xdb'] as const;

function ensureGeoFiles(): void {
  const config = useRuntimeConfig();
  const dataDir = join(process.cwd(), config.dataDir || './data');
  const geoDir = join(dataDir, 'geo');
  if (!existsSync(geoDir)) mkdirSync(geoDir, { recursive: true });

  for (const name of FILES) {
    const target = join(geoDir, name);
    if (existsSync(target) && statSync(target).size > 1024) continue;

    // 从依赖包内拷贝（部署时 pnpm install 会带上）
    try {
      const require = createRequire(import.meta.url);
      const source = join(dirname(require.resolve('ip2region/package.json')), 'data', name);
      if (existsSync(source)) {
        copyFileSync(source, target);
        console.info(`[geo] 已从 ip2region 包拷贝 ${name} 到 data/geo`);
        continue;
      }
    } catch {
      // 未安装 ip2region（已改用 ip2region.js）时走下面的警告
    }

    console.warn(
      `[geo] 缺少归属地数据文件 ${target}\n` +
        `      请从 https://github.com/lionsoul2014/ip2region/tree/master/data 下载 ${name} 放入该目录，\n` +
        `      或执行 pnpm add -D ip2region 让本插件自动拷贝。缺少时公网 IP 归属地显示「未知」。`,
    );
  }
}

export default defineNitroPlugin(() => {
  ensureGeoFiles();
  // 预热：把 xdb 读进内存，避免第一个公网请求等 48MB 读盘
  void warmupGeo().catch((error) => {
    console.error('[geo] 预热失败:', error);
  });
});
