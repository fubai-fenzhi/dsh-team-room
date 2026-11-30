/**
 * member.test.mjs —— #695 /api/member sessionId 唯一性（409 + 现有名字）
 * 用临时状态目录，绝不碰真实 coordination/state.json
 */
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-member-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [], seen: {}, nextId: 1,
  members: [
    { name: '拾遗', role: 'dev', sessionId: 'session-a' },
    { name: '青禾', role: 'dev', sessionId: 'session-b' },
  ],
}), 'utf8');
configure({ dir });

const BASE = 'http://127.0.0.1:19388';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

async function postMember(body) {
  const r = await handleFetch(new Request(BASE + '/team-room/api/member', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return { status: r.status, json: await r.json() };
}

let r = await postMember({ name: '拾遗', sessionId: 'session-a', role: 'dev' });
check('同名同 session 重登记 -> 200', r.status === 200 && r.json.ok === true, JSON.stringify(r.json));

r = await postMember({ name: '听澜', sessionId: 'session-a', role: 'dev' });
check('抢别人的 session -> 409', r.status === 409, 'status=' + r.status);
check('409 回现有名字', r.json.error === 'sessionId already bound' && r.json.existing === '拾遗'
  && Array.isArray(r.json.existingNames) && r.json.existingNames.includes('拾遗'), JSON.stringify(r.json));

const afterConflict = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));
check('409 不落盘、不创建成员', !afterConflict.members.some((m) => m.name === '听澜')
  && afterConflict.members.filter((m) => m.sessionId === 'session-a').length === 1,
  'members=' + afterConflict.members.map((m) => m.name).join(','));

r = await postMember({ name: '听澜', sessionId: 'session-c', role: 'dev' });
check('新 session 绑定新成员 -> 200', r.status === 200 && r.json.member?.sessionId === 'session-c', JSON.stringify(r.json));

r = await postMember({ name: '青禾', sessionId: '' });
check('空 sessionId 解绑 -> 200 且为 null', r.status === 200 && r.json.member?.sessionId === null, JSON.stringify(r.json));

r = await postMember({ name: '青禾', sessionId: 'session-b' });
check('解绑后可重新绑定原 session -> 200', r.status === 200 && r.json.member?.sessionId === 'session-b', JSON.stringify(r.json));

r = await postMember({ name: '青禾', sessionId: null });
check('null sessionId 解绑 -> 200 且为 null', r.status === 200 && r.json.member?.sessionId === null, JSON.stringify(r.json));

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
