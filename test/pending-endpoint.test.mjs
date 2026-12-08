/**
 * pending-endpoint.test.mjs — 待拍板自检端点（/api/pending + ?format=html）
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-pending-'));
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
writeFileSync(join(dir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
writeFileSync(join(dir, 'PENDING-DECISIONS.md'), [
  '# 待拍板',
  '',
  '### P-013 协作室存档口径',
  '- 现状：state.json 只留 1000 条。',
  '- 要你定：A/B/C。',
  '',
  '### P-014 桌宠接 0.6B',
  '- 现状：语音链路可用。',
  '- 要你定：做/不做。',
  '',
].join('\n'), 'utf8');
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const BASE = 'http://127.0.0.1:19395';
const get = (path, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { headers }));

const json = await (await get('/api/pending', { 'x-room-token': tokens.internal })).json();
check('internal 取 /api/pending JSON', json.ok === true && json.items.length === 2 && json.items[0].id === 'P-013', 'items=' + (json.items || []).length);

const htmlRes = await get('/api/pending?format=html', { 'x-room-token': tokens.internal });
const html = await htmlRes.text();
check('?format=html 返回服务端列表', htmlRes.status === 200 && html.includes('P-013') && html.includes('P-014') && html.includes('pendingList'), 'bytes=' + html.length);
check('列表带回复按钮', html.includes('data-reply="P-013"') && html.includes('发到老板频道'));
check('列表带「要你定」选项（不只现状）', html.includes('要你定：A/B/C') && html.includes('现状：state.json'), 'action=rendered');

const guest = await get('/api/pending');
check('guest 不可读 pending', guest.status === 403);

const emptyDir = mkdtempSync(join(tmpdir(), 'team-room-pending-empty-'));
writeFileSync(join(emptyDir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
writeFileSync(join(emptyDir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
writeFileSync(join(emptyDir, 'PENDING-DECISIONS.md'), '# 待拍板\n', 'utf8');
configure({ dir: emptyDir });
const emptyHtml = await (await get('/api/pending?format=html', { 'x-room-token': tokens.internal })).text();
check('空清单有占位文案', emptyHtml.includes('暂无待拍板'));

const page = await (await get('/')).text();
check('页面打开时现取 /api/pending', page.includes('loadPending') && page.includes("api('/pending'") && page.includes('暂无待拍板'));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
