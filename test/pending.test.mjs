/**
 * pending.test.mjs —— 「待拍板」解析与 /api/state 暴露
 * 只读 PENDING-DECISIONS.md；用临时目录，绝不碰真实 coordination/。
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, readPendingDecisions } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-pending-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1,
}), 'utf8');
writeFileSync(join(dir, 'PENDING-DECISIONS.md'), `# 待拍板

## 还等你（2 项）

### P-001 批准 0.2.10
- 现状：0.2.9 是 latest
- **只能你点**：npm Approve
- 批完我让听澜复查

### P-004 Trusted Publisher
- 这是什么：让 npm 信任 GitHub Actions
- 现在：没配
- **要你做**：填仓库 + workflow
- 配好之后：CI 一键发版

## 已办

- P-002 已完成
`, 'utf8');
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify({ guest: 'gggggggggggggggggggggggggggggggg', internal: 'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii', admin: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'utf8');
const INTERNAL = 'i'.repeat(32);
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const parsed = readPendingDecisions();
check('按 ### P-00X 切出 2 条', parsed.items.length === 2, 'items=' + parsed.items.length);
check('编号/标题', parsed.items[0].id === 'P-001' && parsed.items[0].title === '批准 0.2.10', JSON.stringify(parsed.items[0]));
check('现状/动作/影响', parsed.items[0].status.includes('0.2.9') && parsed.items[0].action.includes('npm Approve') && parsed.items[0].impact.includes('听澜'), JSON.stringify(parsed.items[0]));
check('未知 bullet 归入影响', parsed.items[1].impact.includes('CI 一键发版'), JSON.stringify(parsed.items[1]));

const r = await handleFetch(new Request('http://127.0.0.1:19399/team-room/api/state'));
const j = await r.json();
check('/api/state 带 pending', j.pending && Array.isArray(j.pending.items) && j.pending.items.length === 2, 'status=' + r.status);

const pageRes = await handleFetch(new Request('http://127.0.0.1:19399/team-room/'));
const html = await pageRes.text();
check('页面含待拍板入口与容器', html.includes('data-dtab="pending"') && html.includes('pendingList') && html.includes('data-reply'), 'bytes=' + html.length);
check('页面回复走 channel=boss', html.includes('replyPending') && html.includes("channel: 'boss'"), '');

// 回复按钮实际调用的就是下面这条：POST /api/message + channel=boss
const reply = await handleFetch(new Request('http://127.0.0.1:19399/team-room/api/message', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-room-token': INTERNAL },
  body: JSON.stringify({ from: 'human', channel: 'boss', text: 'P-004 已阅' }),
}));
const rj = await reply.json();
check('回复 -> 200 且 channel=boss', reply.status === 200 && rj.channel === 'boss', JSON.stringify(rj));
const after = await (await handleFetch(new Request('http://127.0.0.1:19399/team-room/api/state', { headers: { 'x-room-token': INTERNAL } }))).json();
check('boss 消息已落盘', after.messages.some((m) => m.channel === 'boss' && m.text === 'P-004 已阅'), 'messages=' + after.messages.length);

// 文件改后再请求 /api/state，应看到新清单（5 条），证明「刷新能看到」
const five = ['P-001', 'P-002', 'P-003', 'P-004', 'P-005']
  .map((id) => '### ' + id + ' 标题' + id + '\n- 现状：状态' + id + '\n- 要你做：动作' + id + '\n- 影响：影响' + id)
  .join('\n\n');
writeFileSync(join(dir, 'PENDING-DECISIONS.md'), '# 待拍板\n\n## 还等你（5 项）\n\n' + five + '\n', 'utf8');
const changed = await (await handleFetch(new Request('http://127.0.0.1:19399/team-room/api/state'))).json();
check('文件改为 5 条后 state 同步', changed.pending.items.length === 5, 'items=' + changed.pending.items.length);

writeFileSync(join(dir, 'PENDING-DECISIONS.md'), '# 空清单\n\n## 还等你（0 项）\n', 'utf8');
const emptyState = await (await handleFetch(new Request('http://127.0.0.1:19399/team-room/api/state'))).json();
check('文件改为空后 state 归 0', emptyState.pending.items.length === 0, 'items=' + emptyState.pending.items.length);

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
