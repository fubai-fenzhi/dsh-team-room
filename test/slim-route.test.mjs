/**
 * slim-route.test.mjs — 生产页面路由：默认 A，?slim=B 预览；版本 0.9.10。
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle } from '../lib/legacy-room.mjs';

const dir = mkdtempSync(join(tmpdir(), 'slim-route-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify({ guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) }), 'utf8');
configure({ dir });

async function page(url) {
  const chunks = [];
  let done;
  const finished = new Promise((resolve) => { done = resolve; });
  const req = { method: 'GET', url, headers: {}, async *[Symbol.asyncIterator]() {} };
  const res = { writeHead() {}, setHeader() {}, write(c) { chunks.push(Buffer.from(c)); }, end(c) { if (c) chunks.push(Buffer.from(c)); done(); } };
  await handle(req, res);
  await finished;
  return Buffer.concat(chunks).toString('utf8');
}

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const a = await page('/');
check('默认 A：body data-slim=a', a.includes('<body data-slim="a">'));
check('默认 A：版本 0.9.10', a.includes('name="app-version" content="0.9.10"'));
check('默认 A：类型标签行 + 时间范围仍在', a.includes('id="typeRow"') && a.includes('id="timeRange"'));
check('默认 A：任务筛选不渲染/被 CSS 隐藏', a.includes('body[data-slim="a"] .taskpick') || a.includes('body[data-slim="a"] .taskpick'));

const b = await page('/?slim=B');
check('?slim=B：body data-slim=b', b.includes('<body data-slim="b">'));
check('?slim=B：三页签按钮存在', b.includes('data-dtab="chat"') && b.includes('data-dtab="todo"') && b.includes('data-dtab="roster"'));
check('?slim=B：类型标签行 + 时间范围仍在', b.includes('id="typeRow"') && b.includes('id="timeRange"'));
const other = await page('/?slim=weird');
check('未知 slim 回落 A', other.includes('<body data-slim="a">'));

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
