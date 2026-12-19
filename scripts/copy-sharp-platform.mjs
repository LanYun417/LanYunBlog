/**
 * 打包产物补齐 Linux 平台的 sharp 原生二进制。
 *
 * Nitro 打包时只会拷贝当前开发机（Windows）匹配的 `@img/sharp-*`，
 * 直接部署到 Linux 会报「Could not load the "sharp" module」。
 * 这里把 `pnpm-workspace.yaml` 里允许安装的 Linux x64 二进制
 * （glibc + musl）从 pnpm 虚拟存储复制进 `.output/server/node_modules/@img/`。
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.cwd());
const pnpmDir = join(root, 'node_modules', '.pnpm');
const outputDir = join(root, '.output', 'server', 'node_modules', '@img');

if (!existsSync(pnpmDir)) {
  console.warn('[sharp] 未找到 node_modules/.pnpm，跳过 Linux 二进制补齐');
  process.exit(0);
}

const candidates = readdirSync(pnpmDir).filter((name) => /^@img\+sharp-(linux|libvips-linux)/.test(name));

if (!candidates.length) {
  console.warn('[sharp] pnpm 虚拟存储中没有 Linux 平台二进制');
  process.exit(0);
}

mkdirSync(outputDir, { recursive: true });
let copied = 0;
for (const candidate of candidates) {
  // 目录名形如 `@img+sharp-linux-x64@0.35.6`，还原成真实的包名 `@img/sharp-linux-x64`
  const [scopeAndName] = candidate.split('@').slice(1);
  const packageName = `@${scopeAndName.replace('+', '/')}`;
  if (!packageName) continue;
  const source = join(pnpmDir, candidate, 'node_modules', packageName);
  if (!existsSync(source)) continue;
  const target = join(outputDir, packageName.slice('@img/'.length));
  cpSync(source, target, { recursive: true });
  copied += 1;
  console.log(`[sharp] 已补齐 ${packageName}`);
}

console.log(`[sharp] Linux 平台二进制补齐完成，共 ${copied} 个`);
