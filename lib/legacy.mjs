/**
 * legacy.mjs —— 兼容监听：插件自己听 127.0.0.1:<legacyPort>（默认 3099）
 *
 * 为什么留着：桥、AGENTS.md、技能、快捷方式全都指着 3099；DSH 端口会变，3099 不变。
 * 行为：只绑 loopback；端口被旧 server 占着就**打日志跳过**，不抢、不抛错（这是设计，不是失败）。
 */
import { createServer } from 'node:http';

export function startLegacy({ port = 3099, handler, host = '127.0.0.1', log = console } = {}) {
  if (!port) {
    log.log('[team-room] legacyPort=0，不开兼容监听');
    return null;
  }
  if (typeof handler !== 'function') throw new TypeError('startLegacy 需要 handler');

  const server = createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      log.error('[team-room] legacy handler error: ' + error);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      try { res.end(JSON.stringify({ error: String(error) })); } catch { /* already ended */ }
    });
  });

  server.on('error', (error) => {
    if (error && error.code === 'EADDRINUSE') {
      log.warn('[team-room] ' + host + ':' + port + ' 已被占用（多半是旧 server 还在跑），跳过兼容监听；房间仍由旧进程提供');
      return;
    }
    log.error('[team-room] legacy listen error: ' + error);
  });

  server.listen(port, host, () => {
    const actual = server.address();
    log.log('[team-room] legacy listening on http://' + host + ':' + (actual && actual.port) + '（固定地址，桥/脚本都指这里）');
  });

  return server;
}
