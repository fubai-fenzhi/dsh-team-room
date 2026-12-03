/**
 * kind.test.mjs —— 0.4.0：releases.kind（向后兼容）+ 发布台账只读合并
 */
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-kind-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], activities: [], members: [], seen: {}, nextId: 10,
  // 旧记录：没有 kind → 必须按 plugin 展示
  releases: [{ id: 1, pkg: 'old-pkg', version: '0.1.0', requestedBy: '阿衡', status: 'published', at: new Date().toISOString() }],
}), 'utf8');
writeFileSync(join(dir, 'PUBLISH-LEDGER.md'), [
  '# 发布登记',
  '| # | kind | 目标 | 内容 | 证据 | 批准 | 状态 |',
  '|---|---|---|---|---|---|---|',
  '| P-001 | plugin | npm | gate | tag | 阿衡 | published |',
  '| P-002 | video | B站 | 某视频 | BV123 | 阿衡 | approved |',
  '| P-003 | card | 社区 | 某卡 | #51 | 阿衡 | published |',
].join('\n'), 'utf8');
const ledgerBefore = readFileSync(join(dir, 'PUBLISH-LEDGER.md'), 'utf8');
configure({ dir });

const BASE = 'http://127.0.0.1:19390';
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const post = async (path, body) => (await handleFetch(new Request(BASE + path, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}))).json();
const get = async (path) => (await handleFetch(new Request(BASE + path))).json();

let j = await get('/team-room/api/state');
const old = j.releases.find((r) => r.id === 1);
check('旧记录无 kind → 默认 plugin', old?.kind === 'plugin', 'kind=' + old?.kind);

j = await post('/team-room/api/release', { action: 'request', pkg: 'vid-pkg', version: '1.0.0', kind: 'video', requestedBy: '听澜' });
check('创建 kind=video 的发布请求', j.ok === true, JSON.stringify(j));
j = await get('/team-room/api/state');
const created = j.releases.find((r) => r.pkg === 'vid-pkg');
check('新记录 kind=video 落盘', created?.kind === 'video', 'kind=' + created?.kind);

j = await post('/team-room/api/release', { action: 'request', pkg: 'bad-pkg', version: '1.0.0', kind: 'not-a-kind' });
j = await get('/team-room/api/state');
check('非法 kind → 回落 plugin', j.releases.find((r) => r.pkg === 'bad-pkg')?.kind === 'plugin');

j = await get('/team-room/api/publish-ledger');
check('台账只读解析出 3 行 P-xxx', Array.isArray(j.items) && j.items.length === 3, 'n=' + j.items?.length);
check('台账行带 kind（video/card）', j.items.some((r) => r.kind === 'video') && j.items.some((r) => r.kind === 'card'));
check('台账文件未被改动（不写回）', readFileSync(join(dir, 'PUBLISH-LEDGER.md'), 'utf8') === ledgerBefore);

const bad = results.filter((x) => !x[1]);
console.log('\n结果: ' + (results.length - bad.length) + '/' + results.length + ' 通过');
process.exit(bad.length ? 1 : 0);
