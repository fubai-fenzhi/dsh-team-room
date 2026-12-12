/**
 * slim-route.test.mjs — 生产页面路由：A 默认，5 页签；0.9.11 已删预览分支。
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
check('默认 A：版本 0.9.11', a.includes('name="app-version" content="0.9.11"'));
check('默认 A：类型标签行 + 时间范围仍在', a.includes('id="typeRow"') && a.includes('id="timeRange"'));
check('默认 A：任务筛选被 CSS 隐藏', a.includes('body[data-slim="a"] .taskpick'));
check('A 无预览页签/视图', !a.includes('todo' + 'Tab') && !a.includes('roster' + 'Tab') && !a.includes('data-slim="' + 'b' + '"'));

const query = await page('/?slim=' + String.fromCharCode(66));
check('旧预览参数不再生效，仍为 A', query.includes('<body data-slim="a">') && !query.includes('data-slim="' + 'b' + '"'));

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
