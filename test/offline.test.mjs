/**
 * offline.test.mjs —— 不需要 DSH：直接把 fetch Request 喂给适配层
 * 用临时状态目录，绝不碰真实 coordination/state.json
 */
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [{ id: 1, from: 'human', text: 'hello', at: new Date().toISOString(), mentions: [] }],
  tasks: [], releases: [], activities: [], members: [{ name: '拾遗', role: 'dev' }], seen: {}, nextId: 2,
}), 'utf8');
configure({ dir });

const BASE = 'http://127.0.0.1:19387';
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

let r = await handleFetch(new Request(BASE + '/team-room/api/state'));
let j = await r.json();
check('GET /team-room/api/state -> 200 JSON', r.status === 200 && Array.isArray(j.messages), 'messages=' + j.messages.length);

r = await handleFetch(new Request(BASE + '/team-room/'));
const html = await r.text();
check('GET /team-room/ -> 200 HTML', r.status === 200 && /<html/i.test(html), 'bytes=' + html.length);

r = await handleFetch(new Request(BASE + '/team-room/api/activity', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ from: '拾遗', status: 'working', text: '离线自测' }),
}));
j = await r.json();
check('POST /team-room/api/activity -> ok', r.status === 200 && j.ok === true, JSON.stringify(j));

r = await handleFetch(new Request(BASE + '/team-room/api/roster'));
j = await r.json();
check('GET /team-room/api/roster -> 200', r.status === 200 && Array.isArray(j.members), 'members=' + (j.members || []).length);

r = await handleFetch(new Request(BASE + '/team-room/api/nope'));
check('GET 未知路径 -> 404', r.status === 404);

const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));
check('状态写回文件', state.activities.length >= 1, 'activities=' + state.activities.length);

const bad = results.filter((x) => !x[1]);
console.log('\n结果: ' + (results.length - bad.length) + '/' + results.length + ' 通过');
process.exit(bad.length ? 1 : 0);
