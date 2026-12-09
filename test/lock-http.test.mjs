/**
 * lock-http.test.mjs — 0.9.2 单实例写读一致 + lock 文件 + health 状态
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, isReadOnly, lockStatus } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';
import { renderHomePage } from '../lib/home.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const dir = mkdtempSync(join(tmpdir(), 'team-room-lock-http-'));
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
writeFileSync(join(dir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
configure({ dir });
const headers = { 'x-room-token': tokens.internal, 'content-type': 'application/json' };
const post = (path, body) => handleFetch(new Request('http://127.0.0.1:9/team-room' + path, { method: 'POST', headers, body: JSON.stringify(body) }));
const get = (path) => handleFetch(new Request('http://127.0.0.1:9/team-room' + path, { headers }));

check('单实例 isReadOnly=false', isReadOnly() === false && lockStatus().readOnly === false);
check('lock 文件已创建且 pid=本进程', existsSync(join(dir, 'room.lock')) && JSON.parse(readFileSync(join(dir, 'room.lock'), 'utf8')).pid === process.pid);

const write = await post('/api/message', { from: '听澜', text: 'LOCK-WRITER-OK' });
const writeBody = await write.json();
check('单实例写成功', write.status === 200 && writeBody.ok === true, 'status=' + write.status);

const state = await (await get('/api/state')).json();
check('写后读一致', state.messages.some((m) => m.text === 'LOCK-WRITER-OK'));
check('state 带 readOnly=false', state.readOnly === false);

const health = await (await get('/api/health')).json();
check('health 带 pid/readOnly', health.pid === process.pid && health.readOnly === false);

const page = renderHomePage({});
check('页面有只读告警条', page.includes('readonlyBar') && page.includes('只读模式：另一个协作室实例'));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
