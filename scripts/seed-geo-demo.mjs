import { DatabaseSync } from 'node:sqlite';
import { IPv4, loadContentFromFile, newWithBuffer } from 'ip2region.js';

/**
 * 生成访客分布测试数据（用于查看地图热力效果）。
 * 归属地一律取 ip2region 的真实解析结果，保证日志数据与归属地库自洽。
 * 权重模拟真实分布：东部沿海密集、西部稀疏。
 */
const WEIGHTED_IPS = [
  ['223.5.5.5', 320],
  ['114.114.114.114', 260],
  ['202.96.128.86', 240],
  ['117.136.0.1', 210],
  ['180.163.150.1', 190],
  ['112.80.248.75', 180],
  ['119.29.29.29', 170],
  ['171.208.1.1', 150],
  ['120.253.253.1', 130],
  ['182.254.116.116', 120],
  ['110.242.68.66', 110],
  ['61.128.128.68', 100],
  ['218.76.1.1', 90],
  ['113.140.1.1', 80],
  ['120.253.255.3', 75],
  ['59.108.1.1', 70],
  ['221.192.1.1', 62],
  ['202.98.0.68', 55],
  ['220.163.1.1', 48],
  ['219.146.1.1', 42],
  ['183.232.1.1', 36],
  ['202.99.160.68', 30],
  ['202.96.1.1', 26],
  ['202.100.64.68', 20],
  ['222.75.1.1', 14],
  ['202.98.224.1', 8],
];

const OVERSEAS = ['8.8.8.8', '104.16.132.229', '133.242.1.1'];

const METHODS = ['GET', 'GET', 'GET', 'POST'];
const PATHS = [
  '/',
  '/articles',
  '/articles/build-blog-with-nuxt4-sqlite',
  '/categories',
  '/about',
  '/albums',
  '/api/public/articles?page=1',
  '/links',
];
const UAS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) Safari/605.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2) Mobile/15E148',
];

const searcher = newWithBuffer(IPv4, loadContentFromFile('data/geo/ip2region_v4.xdb'));

function toGeo(region) {
  const [country = '', province = '', city = '', isp = ''] = region.split('|');
  const clean = (value) => (value === '0' ? '' : value);
  const parts = [...new Set([clean(country), clean(province), clean(city)].filter(Boolean))];
  return { location: parts.join(' ') || '未知', isp: clean(isp) };
}

const db = new DatabaseSync('./data/lyblog.db');
const insert = db.prepare(
  'INSERT INTO request_logs (method, path, status, duration, ip, location, isp, ua, size) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
);

let total = 0;
db.exec('BEGIN');
try {
  for (const [ip, weight] of WEIGHTED_IPS) {
    const geo = toGeo(await searcher.search(ip));
    const count = Math.max(1, Math.round(weight / 4));
    for (let i = 0; i < count; i++) {
      insert.run(
        METHODS[i % METHODS.length],
        PATHS[i % PATHS.length],
        i % 17 === 0 ? 404 : 200,
        30 + ((i * 37) % 420),
        ip,
        geo.location,
        geo.isp,
        UAS[i % UAS.length],
        1200 + ((i * 911) % 14000),
      );
      total++;
    }
  }
  for (const ip of OVERSEAS) {
    const geo = toGeo(await searcher.search(ip));
    for (let i = 0; i < 6; i++) {
      insert.run('GET', PATHS[i % PATHS.length], 200, 120 + ((i * 50) % 300), ip, geo.location, geo.isp, UAS[0], 2000);
      total++;
    }
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
searcher.close();

console.log('插入测试日志', total, '条');
const rows = db
  .prepare('SELECT location, COUNT(*) c FROM request_logs GROUP BY location ORDER BY c DESC LIMIT 12')
  .all();
for (const row of rows) console.log(String(row.c).padStart(4), row.location);
console.log('覆盖地区数:', db.prepare('SELECT COUNT(DISTINCT location) c FROM request_logs').get().c);
db.close();
