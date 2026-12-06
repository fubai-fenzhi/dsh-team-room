/**
 * views.test.mjs —— 0.5.0「视图」页 + /api/views-data（实时数据、路径存在性）
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, parseMentions } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-views-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [
    { id: 1, from: 'human', text: '看 coordination/INDEX.md 和 coordination/NOPE.md', at: '2026-12-04T06:00:00Z', channel: 'team', mentions: [] },
    { id: 2, from: '阿衡', text: '老板说改 views', at: '2026-12-04T07:00:00Z', channel: 'boss', mentions: [] },
  ],
  tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 3,
}), 'utf8');
// 建一个真实文件用于 exists 断言（workspace 根 = dir 的上一级？buildViewsData 用 STATE_DIR/.. 作 workspace）
import { mkdirSync } from 'node:fs';
mkdirSync(join(dir, '..', 'coordination'), { recursive: true });
writeFileSync(join(dir, '..', 'coordination', 'INDEX.md'), '# index\n', 'utf8');
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify({ guest: 'gggggggggggggggggggggggggggggggg', internal: 'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii', admin: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'utf8');
const INTERNAL = 'i'.repeat(32);
configure({ dir });

const BASE = 'http://127.0.0.1:19391';
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

let res = await handleFetch(new Request(BASE + '/team-room/views'));
check('GET /team-room/views -> 302 重定向', res.status === 302 && res.headers.get('location') === '/', 'status=' + res.status);

res = await handleFetch(new Request(BASE + '/team-room/'));
const html = await res.text();
check('GET /team-room/ -> 200 HTML', res.status === 200 && /<html/i.test(html) && html.length > 1000, 'bytes=' + html.length);
for (const label of ['时间线', '话题合并', '版本对比']) check('首页含 ' + label, html.includes(label));
check('首页内置聊天输入框', html.includes('id="text"') && html.includes('id="sendBtn"'));
check('首页走实时接口', html.includes('/views-data'));
check('首页右侧抽屉含 任务/发布/成员/归属', ['任务', '发布', '成员', '归属'].every((label) => html.includes('data-dtab=') && html.includes(label)));

res = await handleFetch(new Request(BASE + '/team-room/classic'));
const classic = await res.text();
check('/classic 保留旧聊天页', res.status === 200 && classic.includes('聊天') && classic.length > 1000, 'bytes=' + classic.length);

res = await handleFetch(new Request(BASE + '/team-room/api/views-data?limit=500', { headers: { 'x-room-token': INTERNAL } }));
const data = await res.json();
check('views-data 200 + messages', res.status === 200 && Array.isArray(data.messages) && data.messages.length === 2, 'n=' + data.messages?.length);
const first = data.messages.find((m) => m.id === 1);
check('路径存在性：INDEX.md exists', first.files.some((f) => f.rel === 'coordination/INDEX.md' && f.exists));
check('路径存在性：NOPE.md 标不存在', first.files.some((f) => f.rel === 'coordination/NOPE.md' && !f.exists));
check('存在文件带 file:/// href', first.files.filter((f) => f.exists).every((f) => f.href.startsWith('file:///')));
check('boss 频道标记', data.messages.some((m) => m.channel === 'boss'));

res = await handleFetch(new Request(BASE + '/team-room/'));
const home2 = await res.text();
check('首页 200 且内置发送', res.status === 200 && home2.includes('发送') && home2.includes('drawerBtn'));

check('mention 最长前缀：#3043 修法', parseMentions('@停云你还有什么任务', ['停云', '阿衡']).includes('停云') && parseMentions('@阿衡 收到', ['停云', '阿衡']).includes('阿衡'));

const bad = results.filter((x) => !x[1]);
console.log('\n结果: ' + (results.length - bad.length) + '/' + results.length + ' 通过');
process.exit(bad.length ? 1 : 0);
