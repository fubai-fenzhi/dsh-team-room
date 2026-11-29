// harness-025.mjs —— 用 0.2.5 代码在临时目录起一个房间，供 room_verify_025.py 打靶
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle } from './lib/legacy-room.mjs';

const dir = mkdtempSync(join(tmpdir(), 'room025-'));
configure({ dir });

const server = createServer((req, res) => {
  handle(req, res).catch((error) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(error) }));
  });
});
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  console.log('PORT=' + port);
});
setTimeout(() => process.exit(0), 60000);
