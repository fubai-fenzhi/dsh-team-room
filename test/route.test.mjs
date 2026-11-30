/**
 * route.test.mjs —— 405 回归：/team-room 必须注册为 handler（支持 POST），不能是 resource（只放行 GET/HEAD）
 * 用临时状态目录 + 假 ctx，绝不碰真实 coordination/state.json，也不监听端口。
 */
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { apply } from '../lib/index.js';

const dir = mkdtempSync(join(tmpdir(), 'team-room-route-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [], seen: {}, nextId: 1,
  members: [{ name: '拾遗', role: 'dev', sessionId: 'session-a' }],
}), 'utf8');

let route = null;
const disposers = [];
const ctx = {
  effect: (fn) => { const d = fn(); if (typeof d === 'function') disposers.push(d); return d; },
  get: (key) => {
    if (key === 'workingDirectory') return { defaultDirectory: dir };
    return undefined; // 没有 skills 服务：apply 会告警但继续
  },
  webServer: { register: (registered) => { route = registered; return () => {}; } },
};

apply(ctx, { coordinationDir: dir, legacyPort: 0, wakeEnabled: false, wakePollMs: 3600000 });

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

check('注册的是 handler 路由（不是 resource）',
  route && route.kind === 'prefix' && route.path === '/team-room'
  && typeof route.handler === 'function' && route.resource === undefined,
  'kind=' + (route && route.kind) + ' hasHandler=' + typeof (route && route.handler) + ' hasResource=' + typeof (route && route.resource));

function makeReq(method, url, body) {
  return {
    method, url,
    headers: { host: '127.0.0.1:7829', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)); },
  };
}
function makeRes() {
  const out = { status: 0, headers: {}, body: '' };
  return {
    out,
    writeHead(status, headers) { out.status = status; Object.assign(out.headers, headers || {}); },
    setHeader(k, v) { out.headers[k] = v; },
    write(chunk) { if (chunk) out.body += Buffer.from(chunk).toString('utf8'); },
    end(chunk) { if (chunk) out.body += Buffer.from(chunk).toString('utf8'); },
  };
}

// 1) POST /team-room/api/activity（面板写操作）必须 200，而不是宿主层的 405
let res = makeRes();
await route.handler(makeReq('POST', '/team-room/api/activity', { from: '拾遗', status: 'working', text: '405 回归' }), res);
let j = null;
try { j = JSON.parse(res.out.body); } catch { /* keep null */ }
check('POST /team-room/api/activity -> 200 ok', res.out.status === 200 && j && j.ok === true,
  'status=' + res.out.status + ' body=' + res.out.body.slice(0, 80));

// 2) POST /team-room/api/message（面板发消息）必须 200
res = makeRes();
await route.handler(makeReq('POST', '/team-room/api/message', { from: 'human', text: '面板写操作验收' }), res);
try { j = JSON.parse(res.out.body); } catch { j = null; }
check('POST /team-room/api/message -> 200 且落盘', res.out.status === 200 && j && j.ok === true,
  'status=' + res.out.status + ' body=' + res.out.body.slice(0, 80));

// 3) GET /team-room/ 仍是页面；GET 路径不受影响
res = makeRes();
await route.handler(makeReq('GET', '/team-room/'), res);
check('GET /team-room/ -> 200 HTML', res.out.status === 200 && /<html/i.test(res.out.body), 'bytes=' + res.out.body.length);

// 3b) HEAD 仍可用（旧 resource 路由支持 HEAD，切换 handler 后不能丢）
res = makeRes();
await route.handler(makeReq('HEAD', '/team-room/'), res);
check('HEAD /team-room/ -> 200', res.out.status === 200, 'status=' + res.out.status);

// 4) 非本机 Host 仍被 local-guard 拦（403）
res = makeRes();
const foreign = makeReq('POST', '/team-room/api/message', { from: 'human', text: 'x' });
foreign.headers.host = 'evil.example.com';
await route.handler(foreign, res);
check('非本机 Host -> 403', res.out.status === 403, 'status=' + res.out.status);

const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));
check('消息已写回 state.json', state.messages.some((m) => m.text === '面板写操作验收'), 'messages=' + state.messages.length);

for (const dispose of disposers) { try { dispose(); } catch { /* already closed */ } }
const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
