/**
 * query.test.mjs —— /api/state 历史分页/日期/搜索参数（不碰真实 coordination）
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-q-'));
const day = (y, m, d, h = 10) => new Date(y, m - 1, d, h, 0, 0).toISOString();
const messages = [];
let id = 1;
// 12-01：300 条
for (let i = 0; i < 300; i++) {
  messages.push({ id: id++, from: i % 2 ? '停云' : '拾遗', text: '历史消息 ' + i, at: day(2026, 12, 1, 8), mentions: [] });
}
// 12-02：3 条（其中 fake-green 关键词）
messages.push({ id: id++, from: '观澜', text: '12-02 复盘：fake-green 那个片子的问题', at: day(2026, 12, 2, 9), mentions: [] });
messages.push({ id: id++, from: '停云', text: '收到，重渲', at: day(2026, 12, 2, 9), mentions: [] });
messages.push({ id: id++, from: '阿衡', text: '按新口径', at: day(2026, 12, 2, 10), mentions: [] });
// 今天：2 条
messages.push({ id: id++, from: 'human', text: '今天的问题', at: new Date().toISOString(), mentions: [] });
messages.push({ id: id++, from: '阿衡', text: '今天回复', at: new Date().toISOString(), mentions: [] });

writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages, tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: id,
}), 'utf8');
configure({ dir });

const BASE = 'http://127.0.0.1:19388';
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const get = async (query = '') => (await handleFetch(new Request(BASE + '/team-room/api/state' + query))).json();

// ① 旧行为：不传参 → 全量、无 hasMore 字段
let j = await get('');
check('无参数：messages 全量 305', j.messages.length === 305, 'n=' + j.messages.length);
check('无参数：不带 hasMore（旧行为不变）', j.hasMore === undefined && j.nextBefore === undefined);

// ② 当天 + limit 200
const todayStart = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); })();
j = await get('?since=' + encodeURIComponent(todayStart) + '&limit=200');
check('当天 + limit=200 ≤200 条', j.messages.length > 0 && j.messages.length <= 200, 'n=' + j.messages.length);
check('当天窗口 hasMore=true（还有更早）', j.hasMore === true && Number(j.nextBefore) > 0);

// ③ 按日期：12-02 只显示那天（3 条）
const start = new Date(2026, 11, 2, 0, 0, 0).toISOString();
const end = new Date(2026, 11, 3, 0, 0, 0).toISOString();
j = await get('?since=' + encodeURIComponent(start) + '&until=' + encodeURIComponent(end) + '&limit=200');
check('12-02 只显示当天 3 条', j.messages.length === 3, 'n=' + j.messages.length);
check('12-02 无跨天消息', j.messages.every((m) => m.at.slice(0, 10) === '2026-12-02'));

// ④ 搜索 fake-green（服务端过滤，≤50）
j = await get('?q=' + encodeURIComponent('fake-green') + '&limit=50');
check('搜索 fake-green 命中 1 条且 ≤50', j.messages.length === 1 && j.messages.length <= 50, 'n=' + j.messages.length);
check('搜索命中正文正确', /fake-green/.test(j.messages[0].text));

// ⑤ before 分页：取昨天窗口前 100 条
j = await get('?limit=100&before=' + 301);
check('before 分页只取更早的 100 条', j.messages.length === 100 && j.messages.every((m) => m.id < 301), 'n=' + j.messages.length);

// ⑥ 搜发送人
j = await get('?q=' + encodeURIComponent('观澜') + '&limit=50');
check('搜索发送人命中', j.messages.length >= 1 && j.messages.every((m) => m.from === '观澜' || /观澜/.test(m.text)));

const bad = results.filter((x) => !x[1]);
console.log('\n结果: ' + (results.length - bad.length) + '/' + results.length + ' 通过');
process.exit(bad.length ? 1 : 0);
