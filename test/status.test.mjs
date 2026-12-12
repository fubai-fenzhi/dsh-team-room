/**
 * status.test.mjs —— 0.2.5「待验收」+ 提案 §7 五条验收
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle } from '../lib/legacy-room.mjs';
import { STATUS_STYLE, renderPage } from '../lib/page.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const dir = mkdtempSync(join(tmpdir(), 'status-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [
    { id: 10, pkg: 'demo', goal: '演示', status: 'planned' },
    { id: 11, pkg: 'old', goal: '老任务', status: 'done' },
  ],
  releases: [], activities: [], members: [], seen: {}, nextId: 100,
}), 'utf8');
configure({ dir });

async function call(method, url, body) {
  const chunks = [];
  let done;
  const finished = new Promise((r) => { done = r; });
  const req = { method, url, headers: {},
    async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(JSON.stringify(body)); } };
  const res = { writeHead() {}, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); },
    end(c) { if (c) chunks.push(Buffer.from(c)); done(); } };
  await handle(req, res);
  await finished;
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// §7① 三个动作各一条：交付→橙、通过→绿、退回→蓝+理由
let r = await call('POST', '/api/report', { taskId: 10, from: '拾遗', status: 'started' });
r = await call('POST', '/api/report', { taskId: 10, from: '拾遗', status: 'delivered', text: '交了' });
check('①交付 → delivered + 橙', r.task.status === 'delivered' && STATUS_STYLE.delivered.cls === 'tag-orange',
  r.task.status + '/' + STATUS_STYLE.delivered.cls);

r = await call('POST', '/api/report', { taskId: 10, from: '阿衡', status: 'accepted', reviewer: '阿衡' });
check('①通过 → accepted + 绿', r.task.status === 'accepted' && STATUS_STYLE.accepted.cls === 'tag-green',
  r.task.status + '/' + STATUS_STYLE.accepted.cls);

// 退回前先回到 delivered 态
await call('POST', '/api/report', { taskId: 10, from: '拾遗', status: 'delivered', text: '再交一次' });
r = await call('POST', '/api/report', { taskId: 10, from: '阿衡', status: 'returned', text: '文案不对' });
check('①退回 → returned + 蓝 + 理由', r.task.status === 'returned' && STATUS_STYLE.returned.cls === 'tag-blue' && r.task.returnReason === '文案不对',
  r.task.status + '/' + STATUS_STYLE.returned.cls + '/' + r.task.returnReason);

// §7② 越权 accept（观澜）→ 403
const forbidden = await call('POST', '/api/report', { taskId: 10, from: '观澜', status: 'accepted' });
check('②越权 accept → 403', forbidden.error && /验收人|管理员/.test(forbidden.error), JSON.stringify(forbidden).slice(0, 60));

// §7③ 旧 done 任务页面显示不变（不在映射表里 → 原样显示）
await call('POST', '/api/report', { taskId: 11, from: '拾遗', status: 'started' });
check('③旧 done 映射为完成绿', STATUS_STYLE.done && STATUS_STYLE.done.label === '完成' && STATUS_STYLE.done.cls === 'tag-green', JSON.stringify(STATUS_STYLE.done));

// §7④ taskCounts 与实际一致
const st = await call('GET', '/api/state');
const actual = {};
for (const task of st.tasks) actual[task.status] = (actual[task.status] || 0) + 1;
check('④ taskCounts 与 tasks 一致', JSON.stringify(st.taskCounts) === JSON.stringify(actual),
  JSON.stringify(st.taskCounts) + ' vs ' + JSON.stringify(actual));

// §7⑤ 连续两次退回后第三次由 human 处理
await call('POST', '/api/report', { taskId: 10, from: '拾遗', status: 'delivered', text: '第三次交' });
r = await call('POST', '/api/report', { taskId: 10, from: '阿衡', status: 'returned', text: '第二次退回' });
check('⑤第二次退回记满 returnCount=2', r.task.returnCount === 2, String(r.task.returnCount));

await call('POST', '/api/report', { taskId: 10, from: '拾遗', status: 'delivered', text: '第四次交' });
const blockedByAdmin = await call('POST', '/api/report', { taskId: 10, from: '阿衡', status: 'returned', text: '第三次退回' });
check('⑤第三次退回被挡（要求 human）', blockedByAdmin.error && /human/.test(blockedByAdmin.error), JSON.stringify(blockedByAdmin).slice(0, 60));

const byHuman = await call('POST', '/api/report', { taskId: 10, from: 'human', status: 'accepted', reviewer: 'human' });
check('⑤ human 接手可以推进（流程不断）', byHuman.task && byHuman.task.status === 'accepted', JSON.stringify(byHuman).slice(0, 60));

// 页面注入：STATUS_STYLE 真的进了 HTML
const html = renderPage();
check('页面注入 STATUS_STYLE 且无残留占位', html.includes('tag-orange') && !html.includes('/*STATUS_STYLE*/{}'),
  html.length + ' bytes');

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
