/**
 * seen.test.mjs — 0.6.4 红点修复：/api/seen 服务端游标 + 页面点击/打开即清
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-seen-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [
    { id: 1, from: '阿衡', text: '全体', at: '2026-12-07T12:00:00Z', channel: 'team', mentions: [] },
    { id: 2, from: '阿衡', text: '内勤', at: '2026-12-07T12:01:00Z', channel: 'dsh', mentions: [] },
    { id: 3, from: '停云', text: '老板', at: '2026-12-07T12:02:00Z', channel: 'boss', mentions: [] },
  ],
  tasks: [], releases: [], activities: [], members: [], seen: { human: 0 }, nextId: 4,
}), 'utf8');
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const BASE = 'http://127.0.0.1:19396';
const get = (path) => handleFetch(new Request(BASE + '/team-room' + path));
const post = (path, body) => handleFetch(new Request(BASE + '/team-room' + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
}));

const r1 = await post('/api/seen', { name: 'human' });
const b1 = await r1.json();
check('无 throughId：清到最新 id', r1.status === 200 && b1.seen === 3, JSON.stringify(b1));

const s1 = await (await get('/api/state')).json();
check('state.seen.human 落盘 = 3', s1.seen.human === 3, 'seen=' + JSON.stringify(s1.seen));

const r2 = await post('/api/seen', { name: 'human', throughId: 2 });
const b2 = await r2.json();
check('throughId 不回退', r2.status === 200 && b2.seen === 3, JSON.stringify(b2));

const page = await (await get('/')).text();
check('页面打开即调 /api/seen human', page.includes("markServerSeen('human')") && page.includes("api('/seen'"), 'page=' + page.length);
check('频道/老板页签清红点走服务端', page.includes("clearLocalSeen()") && page.includes("markServerSeen('human')"));

const bad = await post('/api/seen', {});
check('缺 name → 400', bad.status === 400);

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
