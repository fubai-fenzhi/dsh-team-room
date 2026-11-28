/**
 * legacy.test.mjs —— 兼容监听：能起、能服务、鉴权生效、端口占用只告警
 * 注意：legacyPort=0 在约定里表示「关闭」，所以测试用「先取空闲端口」而不是 0。
 */
import { createServer, request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle } from '../lib/legacy-room.mjs';
import { startLegacy } from '../lib/legacy.mjs';
import { localGuard } from '../lib/guard.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const quiet = { log: () => {}, warn: () => {}, error: () => {} };

async function freePort() {
  const s = createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const port = s.address().port;
  s.close();
  await once(s, 'close');
  return port;
}

const dir = mkdtempSync(join(tmpdir(), 'legacy-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [{ id: 1, from: 'human', text: 'hi', at: new Date().toISOString(), mentions: [] }],
  tasks: [], releases: [], activities: [], members: [{ name: '拾遗' }], seen: {}, nextId: 2,
}), 'utf8');
configure({ dir });

check('legacyPort=0 表示关闭（返回 null）', startLegacy({ port: 0, handler: () => {}, log: quiet }) === null);

const port = await freePort();
const server = startLegacy({
  port,
  handler: (req, res) => {
    const denied = localGuard(req);
    if (denied) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end('{}');
      return undefined;
    }
    return handle(req, res);
  },
  log: quiet,
});
await once(server, 'listening');
check('legacy 只绑 loopback', server.address().address === '127.0.0.1', server.address().address + ':' + server.address().port);

let res = await fetch('http://127.0.0.1:' + port + '/api/state');
const j = await res.json();
check('legacy /api/state 200', res.status === 200 && Array.isArray(j.messages), 'messages=' + j.messages.length);

res = await fetch('http://127.0.0.1:' + port + '/api/health');
check('legacy /api/health 200', res.status === 200);

// fetch 会丢掉 Host（forbidden header），所以用 node:http 真发一个伪造 Host
const fakeStatus = await new Promise((resolve, reject) => {
  const req = httpRequest({ host: '127.0.0.1', port, path: '/api/state', method: 'GET', headers: { Host: 'evil.example' } }, (res2) => {
    res2.resume();
    resolve(res2.statusCode);
  });
  req.on('error', reject);
  req.end();
});
check('legacy 伪造 Host 403', fakeStatus === 403, 'status=' + fakeStatus);

res = await fetch('http://127.0.0.1:' + port + '/');
const html = await res.text();
check('legacy 首页 200 HTML', res.status === 200 && /<html/i.test(html), html.length + ' bytes');

// 与 webServer 共用同一份 state：写一条，再读回
res = await fetch('http://127.0.0.1:' + port + '/api/activity', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ from: '拾遗', status: 'working', text: 'legacy 自测' }),
});
const w = await res.json();
check('legacy 写入 activity', res.status === 200 && w.ok === true, JSON.stringify(w));

server.close();
await once(server, 'close');

// 端口被占：再起一个同端口，只告警不抛
let warned = 0;
const s1 = startLegacy({ port: await freePort(), handler: () => {}, log: quiet });
await once(s1, 'listening');
const busy = s1.address().port;
const s2 = startLegacy({ port: busy, handler: () => {}, log: { log: () => {}, warn: () => { warned += 1; }, error: () => {} } });
await new Promise((r) => setTimeout(r, 300));
check('端口占用只告警不抛错', warned >= 1, 'warnings=' + warned);
try { s1.close(); s2?.close(); } catch { /* ignore */ }

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);