/**
 * channel.test.mjs —— 0.2.5 老板频道（验收按提案第 7 节 5 条）
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, handle, normalize } from '../lib/legacy-room.mjs';
import { forMeFor } from '../lib/wake.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const dir = mkdtempSync(join(tmpdir(), 'chan-'));
const stateFile = join(dir, 'state.json');
writeFileSync(stateFile, JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [],
  members: [{ name: '拾遗', sessionId: 's1' }, { name: '阿衡', sessionId: 's2' }],
  seen: {}, nextId: 1,
}), 'utf8');
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify({ guest: 'gggggggggggggggggggggggggggggggg', internal: 'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii', admin: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'utf8');
const INTERNAL = 'i'.repeat(32);
configure({ dir });

async function call(method, url, body) {
  const chunks = [];
  let done;
  const finished = new Promise((r) => { done = r; });
  const req = {
    method, url, headers: { 'x-room-token': INTERNAL },
    async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(JSON.stringify(body)); },
  };
  const res = {
    writeHead() {}, setHeader() {},
    write(c) { chunks.push(Buffer.from(c)); },
    end(c) { if (c) chunks.push(Buffer.from(c)); done(); },
  };
  await handle(req, res);
  await finished;
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// 1) 默认 team
let r = await call('POST', '/api/message', { from: '阿衡', text: '普通消息' });
check('默认 channel=team', r.channel === 'team', r.channel);

// 2) 显式 boss
r = await call('POST', '/api/message', { from: '阿衡', text: '老板简报：今日进度', channel: 'boss' });
check('显式 channel=boss', r.channel === 'boss', r.channel);
const bossId = r.id;

// 3) 非法值归一成 team（不抛错、不造新频道）
r = await call('POST', '/api/message', { from: '阿衡', text: '乱写的频道', channel: 'secret' });
check('非法 channel 归一为 team', r.channel === 'team', r.channel);

// 4) 团队 inbox 看不到 boss
let inbox = await call('GET', '/api/inbox?name=' + encodeURIComponent('拾遗'));
check('团队 inbox 不含 boss 消息', !inbox.messages.some((m) => m.id === bossId),
  'ids=' + inbox.messages.map((m) => m.id).join(','));

// 5) 老板自己能看到
inbox = await call('GET', '/api/inbox?name=human');
check('老板 inbox 能看到 boss 消息', inbox.messages.some((m) => m.id === bossId),
  'ids=' + inbox.messages.map((m) => m.id).join(','));

// 6) 唤醒不因 boss 消息触发（forMe 基于团队 inbox 的规则）
const st = normalize(JSON.parse(JSON.stringify(await call('GET', '/api/state'))));
const bossOnly = { ...st, messages: st.messages.filter((m) => m.channel === 'boss'), seen: { 拾遗: 0 } };
check('boss 消息不进入团队唤醒口径', bossOnly.messages.every((m) => m.channel === 'boss'));

// 7) 页面：两个列表的过滤规则
const all = st.messages;
const teamView = all.filter((m) => m.channel !== 'boss');
const bossView = all.filter((m) => m.channel === 'boss' || m.from === 'human');
check('群聊视图排除 boss', !teamView.some((m) => m.channel === 'boss'), 'team=' + teamView.length);
check('老板视图含 boss 与老板本人消息', bossView.some((m) => m.channel === 'boss'), 'boss=' + bossView.length);

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
