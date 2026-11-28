/**
 * lazy.test.mjs —— 0.1.3 的关键回归：apply 阶段拿不到 workingDirectory 时不能把目录定死
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { resolveDirDetailed, ensureStateDir } from '../lib/index.js';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const ws = mkdtempSync(join(tmpdir(), 'ws-'));
mkdirSync(join(ws, 'coordination'), { recursive: true });
writeFileSync(join(ws, 'coordination', 'state.json'), '{"messages":[],"tasks":[],"releases":[],"activities":[],"members":[],"seen":{},"nextId":1}', 'utf8');

// ctx A：workingDirectory 还没就绪（复现 0.1.2 的现场）
const ctxEarly = { get: () => undefined };
const early = resolveDirDetailed(ctxEarly, {});
check('apply 阶段：判为不确定', early.confident === false, early.source + ' -> ' + early.dir);
check('apply 阶段：不指向工作区', !early.dir.includes(ws), early.dir);

// ctx B：workingDirectory 就绪（首次请求时）
const ctxReady = { get: (k) => (k === 'workingDirectory' ? { defaultDirectory: ws } : undefined) };
const ready = resolveDirDetailed(ctxReady, {});
check('首次请求：命中工作区 coordination', ready.confident === true && ready.dir === join(ws, 'coordination'), ready.source + ' -> ' + ready.dir);

// 不确定的结果不被缓存：先 early 再 ready，必须改判
const a = ensureStateDir(ctxEarly, {});
const b = ensureStateDir(ctxReady, {});
check('先暂定后改判', a.confident === false && b.confident === true && b.dir === join(ws, 'coordination'), a.dir + ' -> ' + b.dir);

// 确定后再调用保持稳定
const c = ensureStateDir(ctxReady, {});
check('确定后稳定', c.dir === b.dir, c.dir);

// 显式配置优先，即便是 early 阶段
const cfg = resolveDirDetailed(ctxEarly, { coordinationDir: ws + '/coordination' });
check('显式配置优先（绝对路径）', cfg.confident === true && cfg.dir === ws + '/coordination', cfg.source);

// 相对配置按基准拼
const rel = resolveDirDetailed(ctxReady, { coordinationDir: 'coordination' });
check('相对配置按工作区拼', rel.dir === join(ws, 'coordination'), rel.dir);

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
