/**
 * versions-endpoint.test.mjs — D-068 版本对比数据化（/api/versions + 回退 3 条）
 *
 * 覆盖契约：json 正常 6 条 / 文件缺失回退 3 条 / 损坏回退不崩 / ?format=html 可回读 / 页面读 API。
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { configure, readVersionComparisons } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
const BASE = 'http://127.0.0.1:19396';
const get = (path, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { headers }));

function makeRoom(extraFiles = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'team-room-versions-'));
  writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
  writeFileSync(join(dir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
  for (const [name, body] of Object.entries(extraFiles)) writeFileSync(join(dir, name), body, 'utf8');
  return dir;
}

const six = [
  { id: 'D-064', title: '派单契约：4 项 → 6 项', v1: { label: 'v1', quote: '4 项' }, v2: { label: 'v2', quote: '6 项' }, date: '2026-12-09', owner: '阿衡' },
  { id: 'D-066', title: '视频分区：人工智能 → 生活-日常', v1: { label: 'v1', quote: '1011' }, v2: { label: 'v2', quote: 'tid=21' }, date: '2026-12-09', owner: '阿衡 / 停云' },
  { id: 'D-067', title: '视频标签：5 个 → 9 个', v1: { label: 'v1', quote: '5 个' }, v2: { label: 'v2', quote: '9 个' }, date: '2026-12-09', owner: '阿衡 / 停云' },
  { id: 'ROOM-082', title: '待拍板抽屉：崩溃 → 三段渲染 + 草稿', v1: { label: 'v1', quote: '崩溃' }, v2: { label: 'v2', quote: '三段' }, date: '2026-12-09', owner: '听澜 / 阿衡' },
  { id: 'NAMING', title: '会话命名：职责名 → 三段式', v1: { label: 'v1', quote: '职责名' }, v2: { label: 'v2', quote: '三段式' }, date: '2026-12-09', owner: '阿衡' },
  { id: 'BILI-101', title: 'B站登录：TV 扫码 → web 扫码', v1: { label: 'v1', quote: 'TV' }, v2: { label: 'v2', quote: 'web' }, date: '2026-12-09', owner: '听澜 / 停云' },
];

// ① 正常：6 条
const dir = makeRoom({ 'version-comparisons.json': JSON.stringify({ updatedAt: '2026-12-09T11:25:00+08:00', items: six }) });
configure({ dir });
const json = await (await get('/api/versions')).json();
check('/api/versions 返回 6 条', json.ok === true && json.count === 6 && json.items.length === 6, 'count=' + json.count + ' source=' + json.source);
check('第一条是 D-064', json.items[0].id === 'D-064' && json.items[5].id === 'BILI-101');
check('带 updatedAt', json.updatedAt === '2026-12-09T11:25:00+08:00');

const htmlRes = await get('/api/versions?format=html');
const html = await htmlRes.text();
check('?format=html 返回 6 张卡', htmlRes.status === 200 && (html.match(/data-version=/g) || []).length === 6, 'bytes=' + html.length);
check('卡片含 v1/v2 对照', html.includes('派单契约') && html.includes('生活-日常') && html.includes('B站登录'));

const page = await (await get('/')).text();
check('页面启动时读 /api/versions', page.includes('loadVersions') && page.includes("api('/versions')") && page.includes('versionsLoaded'));

// ② 文件缺失：回退内置 3 条，不崩
const emptyDir = makeRoom();
configure({ dir: emptyDir });
const fallback = await (await get('/api/versions')).json();
check('文件缺失回退 3 条', fallback.ok === true && fallback.fallback === true && fallback.count === 3, 'count=' + fallback.count);
check('回退首条是 I-18', fallback.items[0].id === 'I-18' && fallback.items[1].id === 'I-03' && fallback.items[2].id === 'I-16');
const fallbackHtml = await (await get('/api/versions?format=html')).text();
check('回退 html 也是 3 条', (fallbackHtml.match(/data-version=/g) || []).length === 3);

// ③ 文件损坏：回退 3 条 + error，不抛
const badDir = makeRoom({ 'version-comparisons.json': '{ not json' });
configure({ dir: badDir });
const broken = await (await get('/api/versions')).json();
check('损坏文件回退 3 条且带 E_PARSE', broken.ok === true && broken.count === 3 && /E_PARSE/.test(broken.error || ''), 'error=' + broken.error);

// ④ 真实数据文件：6 条（工作区 coordination/version-comparisons.json）
const realDir = resolve(import.meta.dirname, '..', '..', 'coordination');
configure({ dir: realDir });
const real = readVersionComparisons();
check('真实 coordination/version-comparisons.json 有 6 条', real.items.length === 6 && real.items[0].id === 'D-064', 'count=' + real.items.length);

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
