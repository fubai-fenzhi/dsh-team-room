/**
 * task-flow-098.test.mjs — 0.9.8 交代闭环：tasks 新字段 + 6 状态流转 + 旧调用兼容 + 页面渲染。
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle } from '../lib/legacy-room.mjs';
import { renderHomePage } from '../lib/home.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const dir = mkdtempSync(join(tmpdir(), 'task-098-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 100,
}), 'utf8');
configure({ dir });

async function call(method, url, body) {
  const chunks = [];
  let done;
  const finished = new Promise((r) => { done = r; });
  const req = { method, url, headers: {}, async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(JSON.stringify(body)); } };
  const res = { writeHead() {}, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); }, end(c) { if (c) chunks.push(Buffer.from(c)); done(); } };
  await handle(req, res);
  await finished;
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const created = await call('POST', '/api/task', {
  action: 'add', pkg: 'demo', goal: '闭环测试', owner: '拾遗', assignedTo: '拾遗',
  due: '2026-12-13T12:00:00Z', parentId: 99,
});
check('创建返回 #id 且新字段齐全', Number.isInteger(created.id) && created.id > 0, JSON.stringify(created));
const id = created.id;
let state = await call('GET', '/api/state');
let task = state.tasks.find((item) => item.id === id);
check('创建默认 open / verify=pending / reopenCount=0 / parentId',
  task.status === 'open' && task.verify === 'pending' && task.reopenCount === 0 && task.parentId === 99 && task.due === '2026-12-13T12:00:00Z',
  JSON.stringify(task));

await call('POST', '/api/report', { taskId: id, from: '拾遗', status: 'in_progress' });
state = await call('GET', '/api/state');
check('open → in_progress', state.tasks.find((t) => t.id === id).status === 'in_progress');

await call('POST', '/api/report', { taskId: id, from: '拾遗', status: 'delivered', text: '证据: 回读 200' });
state = await call('GET', '/api/state');
task = state.tasks.find((t) => t.id === id);
check('in_progress → delivered + verify pending', task.status === 'delivered' && task.verify === 'pending', JSON.stringify(task));

await call('POST', '/api/report', { taskId: id, from: '阿衡', status: 'verified', reviewer: '阿衡', text: '验收通过' });
state = await call('GET', '/api/state');
task = state.tasks.find((t) => t.id === id);
check('delivered → verified + verify passed', task.status === 'verified' && task.verify === 'passed', JSON.stringify(task));

await call('POST', '/api/report', { taskId: id, from: '阿衡', status: 'reopened', reviewer: '阿衡', text: '证据不足' });
state = await call('GET', '/api/state');
task = state.tasks.find((t) => t.id === id);
check('verified → reopened + verify rejected + reopenCount 1', task.status === 'reopened' && task.verify === 'rejected' && task.reopenCount === 1, JSON.stringify(task));

await call('POST', '/api/report', { taskId: id, from: '拾遗', status: 'blocked', text: '等登录' });
state = await call('GET', '/api/state');
check('reopened → blocked', state.tasks.find((t) => t.id === id).status === 'blocked');

// 旧调用：不传 status 仍是 done → delivered，不变成 in_progress
const old = await call('POST', '/api/task', { action: 'add', pkg: 'legacy', goal: '旧调用' });
await call('POST', '/api/report', { taskId: old.id, from: '拾遗', text: '旧客户端交付' });
state = await call('GET', '/api/state');
check('旧调用不传 status 仍为 delivered', state.tasks.find((t) => t.id === old.id).status === 'delivered');

const page = renderHomePage({ token: 'test-token' });
check('页面任务面板渲染新状态标签', page.includes('已验收') && page.includes('已退回') && page.includes('tag-red') && page.includes('due '), 'bytes=' + page.length);
check('页面不再把任务状态渲染成裸字符串', page.includes('taskStatusBadge') && page.includes('data-task-act="verify"'));

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
