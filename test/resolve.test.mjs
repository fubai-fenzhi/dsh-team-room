/**
 * resolve.test.mjs —— 只测状态目录解析顺序，不需要 DSH
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baseDir, resolveDir, resolveDirDetailed } from '../lib/index.js';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const ws = mkdtempSync(join(tmpdir(), 'ws-'));
mkdirSync(join(ws, 'coordination'), { recursive: true });
writeFileSync(join(ws, 'coordination', 'state.json'), '{}', 'utf8');
const ctx = { get: (k) => (k === 'workingDirectory' ? { defaultDirectory: ws } : undefined) };

check('baseDir = 工作区根', baseDir(ctx) === ws, baseDir(ctx));

check('默认命中 <工作区>/coordination', resolveDir(ctx, {}) === join(ws, 'coordination'), resolveDir(ctx, {}));

check('相对 coordinationDir 按工作区拼', resolveDir(ctx, { coordinationDir: 'coordination' }) === join(ws, 'coordination'),
  resolveDir(ctx, { coordinationDir: 'coordination' }));

const abs = mkdtempSync(join(tmpdir(), 'abs-'));
writeFileSync(join(abs, 'state.json'), '{}', 'utf8');
check('绝对 coordinationDir 原样用（运行时给的）', resolveDir(ctx, { coordinationDir: abs }) === abs, resolveDir(ctx, { coordinationDir: abs }));

const envDir = mkdtempSync(join(tmpdir(), 'env-'));
writeFileSync(join(envDir, 'state.json'), '{}', 'utf8');
process.env.TEAM_ROOM_DIR = envDir;
check('env TEAM_ROOM_DIR 优先于默认', resolveDir(ctx, {}) === envDir, resolveDir(ctx, {}));
delete process.env.TEAM_ROOM_DIR;

// 语义（0.1.3 起）：知道工作区但没 coordination/state.json → 就用 <工作区>/coordination（新建），
// 不要跳到 $DSH_HOME 去建第二份；只有「连工作区都不知道」才用 HOME 兜底。
const ws2 = mkdtempSync(join(tmpdir(), 'ws2-'));
const ctx2 = { get: () => ({ defaultDirectory: ws2 }) };
const noState = resolveDirDetailed(ctx2, {});
check('工作区无 state.json → 仍用工作区 coordination（暂定）',
  noState.dir === join(ws2, 'coordination') && noState.confident === false, noState.source + ' -> ' + noState.dir);

const ctxUnknown = { get: () => undefined };
const homeFallback = resolveDirDetailed(ctxUnknown, {});
check('连工作区都不知道 → $DSH_HOME/coordination 兜底',
  /\.dsh[\\/]coordination$/.test(homeFallback.dir) && homeFallback.confident === false, homeFallback.source + ' -> ' + homeFallback.dir);

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);