/**
 * 从阿里云 DataV 拉取全国地级市高精度边界，合并成 public/geo/china-cities.json。
 * 数据源：https://geo.datav.aliyun.com/areas_v3/bound/{adcode}_full.json
 * 每个省级 _full.json 含其下所有地级市（6 位小数精度）。
 *
 * 为兼容现有地图代码（按 properties.province 过滤），给每个市级 feature 补上
 * province 字段（省级全称）。保留 name / adcode / center / centroid。
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://geo.datav.aliyun.com/areas_v3/bound';
const OUT = join(process.cwd(), 'public/geo/china-cities.json');

// 直辖市：ip2region 只精确到省名（如「中国 北京」），市级底图须用与省同名的整体要素，
// 不能用区县级（东城区等），否则匹配不上。这些省用省级边界本身作为唯一市级要素。
const MUNICIPALITIES = new Set(['北京市', '天津市', '上海市', '重庆市']);

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// 省级 adcode + 名称（从全国省级数据读取）
const provinceFeatures = (await fetchJson(`${BASE}/100000_full.json`)).features;
const provinces = provinceFeatures
  .map((f) => ({ adcode: String(f.properties.adcode), name: f.properties.name, feature: f }))
  .filter((p) => /^\d{6}$/.test(p.adcode)); // 跳过 100000_JD 九段线

const features = [];
let failed = 0;

for (const prov of provinces) {
  // 直辖市：直接用省级边界（与省同名），保持与原 china-cities.json 一致的匹配约定
  if (MUNICIPALITIES.has(prov.name)) {
    features.push({
      type: 'Feature',
      properties: {
        name: prov.name,
        province: prov.name,
      },
      geometry: prov.feature.geometry,
    });
    console.log(`[ok] ${prov.name}: 直辖市整体边界（与省同名）`);
    continue;
  }

  const url = `${BASE}/${prov.adcode}_full.json`;
  let json;
  try {
    json = await fetchJson(url);
  } catch (error) {
    console.error(`[skip] ${prov.name}(${prov.adcode}): ${error.message}`);
    failed += 1;
    continue;
  }
  const cities = json.features ?? [];
  for (const city of cities) {
    const props = city.properties ?? {};
    // 只保留地级市/直辖市等有 name 的面要素
    if (!props.name) continue;
    features.push({
      type: 'Feature',
      properties: {
        name: props.name,
        province: prov.name,
      },
      geometry: city.geometry,
    });
  }
  console.log(`[ok] ${prov.name}: ${cities.length} 个市级要素`);
}

const output = { type: 'FeatureCollection', features };
writeFileSync(OUT, JSON.stringify(output));
console.log(`\n完成：${features.length} 个市级要素，${(JSON.stringify(output).length / 1024 / 1024).toFixed(2)} MB`);
console.log(`失败省份：${failed}`);
