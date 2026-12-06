/**
 * channels.test.mjs — 0.6.2 分群：通道白名单 / 页面频道页签 / inbox 带 channel
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, normalizeChannel, CHANNELS } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-channels-'));
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [
    { id: 1, from: '阿衡', text: '旧消息没有 channel 字段', at: '2026-12-06T01:00:00Z', mentions: [] },
    { id: 2, from: '阿衡', text: '内勤消息', at: '2026-12-06T01:01:00Z', channel: 'dsh', mentions: [] },
    { id: 3, from: '阿策', text: '外协消息', at: '2026-12-06T01:02:00Z', channel: 'wb', mentions: [] },
    { id: 4, from: '阿衡', text: '老板简报', at: '2026-12-06T01:03:00Z', channel: 'boss', mentions: [] },
  ],
  tasks: [], releases: [], activities: [], members: [{ name: '阿衡' }, { name: '阿策' }], seen: {}, nextId: 5,
}), 'utf8');
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify({ guest: 'gggggggggggggggggggggggggggggggg', internal: 'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii', admin: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'utf8');
const INTERNAL = 'i'.repeat(32);
const ADMIN = 'a'.repeat(32);
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

check('白名单四个通道', JSON.stringify(CHANNELS) === JSON.stringify(['team', 'boss', 'dsh', 'wb']));
check('normalizeChannel：dsh/wb 保留', normalizeChannel('DSH') === 'dsh' && normalizeChannel('wb') === 'wb');
check('normalizeChannel：非法值回 team', normalizeChannel('x') === 'team' && normalizeChannel('') === 'team' && normalizeChannel(undefined) === 'team');

const BASE = 'http://127.0.0.1:19393';
const state = await (await handleFetch(new Request(BASE + '/team-room/api/state', { headers: { 'x-room-token': ADMIN } }))).json();
const byId = new Map(state.messages.map((m) => [m.id, m]));
check('旧消息默认 team', byId.get(1).channel === 'team');
check('state 保留 dsh/wb/boss', byId.get(2).channel === 'dsh' && byId.get(3).channel === 'wb' && byId.get(4).channel === 'boss');

const sentDsh = await (await handleFetch(new Request(BASE + '/team-room/api/message', { method: 'POST', headers: { 'content-type': 'application/json', 'x-room-token': INTERNAL }, body: JSON.stringify({ from: '阿衡', text: '@阿策 内勤通知', channel: 'dsh' }) }))).json();
check('POST dsh 成功且回 channel=dsh', sentDsh.channel === 'dsh', JSON.stringify(sentDsh));
const sentBad = await (await handleFetch(new Request(BASE + '/team-room/api/message', { method: 'POST', headers: { 'content-type': 'application/json', 'x-room-token': INTERNAL }, body: JSON.stringify({ from: '阿衡', text: '非法通道', channel: 'nope' }) }))).json();
check('非法 channel 落 team', sentBad.channel === 'team', JSON.stringify(sentBad));

const inbox = await (await handleFetch(new Request(BASE + '/team-room/api/inbox?name=阿衡', { headers: { 'x-room-token': INTERNAL } }))).json();
check('inbox 每条带 channel', inbox.messages.every((m) => typeof m.channel === 'string'));
check('inbox 游标语义不变（只有 cursor/unreadCount）', typeof inbox.cursor === 'number' && typeof inbox.unreadCount === 'number');

const page = await (await handleFetch(new Request(BASE + '/team-room/'))).text();
check('页面有频道页签', ['全体', '内勤', '外协', '老板'].every((label) => page.includes(label)) && page.includes('data-channel='));
check('页面 200 且含画布', page.includes('canvasWrap'));

const bad = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - bad.length) + '/' + results.length + ' 通过');
process.exit(bad.length ? 1 : 0);
