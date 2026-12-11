/**
 * auth.test.mjs — 0.6.3 读权限三档：guest/internal/admin、越权 403、页面注入 token
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, filterMessagesByTier, tierOf } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-auth-'));
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [
    { id: 1, from: '阿衡', text: '全体消息', at: '2026-12-06T03:00:00Z', channel: 'team', mentions: [] },
    { id: 2, from: '阿衡', text: '内勤消息', at: '2026-12-06T03:01:00Z', channel: 'dsh', mentions: [] },
    { id: 3, from: '阿策', text: '外协消息', at: '2026-12-06T03:02:00Z', channel: 'wb', mentions: [] },
    { id: 4, from: '阿衡', text: '老板简报', at: '2026-12-06T03:03:00Z', channel: 'boss', mentions: [] },
  ],
  tasks: [], releases: [], activities: [], members: [{ name: '阿衡' }, { name: '阿策' }], seen: {}, nextId: 5,
}), 'utf8');
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const BASE = 'http://127.0.0.1:19394';
const get = (path, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { headers }));
const post = (path, body, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
const channelsOf = (state) => state.messages.map((m) => m.channel).sort().join(',');

const noToken = await (await get('/api/state')).json();
check('无 token 只读 team+wb', channelsOf(noToken) === 'team,wb', channelsOf(noToken));
check('无 token 0 boss / 0 dsh', !noToken.messages.some((m) => m.channel === 'boss' || m.channel === 'dsh'));

const guest = await (await get('/api/state', { 'x-room-token': tokens.guest })).json();
check('guest token 同无 token', channelsOf(guest) === 'team,wb', channelsOf(guest));
const bad = await (await get('/api/state', { 'x-room-token': 'deadbeef' })).json();
check('未知 token 落 guest', channelsOf(bad) === 'team,wb', channelsOf(bad));

const forbidden = await post('/api/message', { from: '阿策', text: '想进内勤', channel: 'dsh' }, { 'x-room-token': tokens.guest });
const forbiddenBody = await forbidden.json();
check('guest 发 dsh → 403 E_CHANNEL_FORBIDDEN', forbidden.status === 403 && forbiddenBody.error === 'E_CHANNEL_FORBIDDEN', JSON.stringify(forbiddenBody));
const guestOk = await post('/api/message', { from: '阿策', text: '外协正常', channel: 'wb' }, { 'x-room-token': tokens.guest });
check('guest 发 wb → 200', guestOk.status === 200, 'status=' + guestOk.status);

const internal = await (await get('/api/state', { 'x-room-token': tokens.internal })).json();
check('internal 能读 dsh+boss+wb', ['dsh', 'boss', 'wb'].every((ch) => internal.messages.some((m) => m.channel === ch)), channelsOf(internal));
check('internal 能读到外协 #4190 类消息', internal.messages.some((m) => m.channel === 'wb' && m.from === '阿策'), channelsOf(internal));
const internalBoss = await post('/api/message', { from: '阿衡', text: '内部发 boss', channel: 'boss' }, { 'x-room-token': tokens.internal });
check('internal 可发 boss', internalBoss.status === 200, 'status=' + internalBoss.status);

const admin = await (await get('/api/state', { 'x-room-token': tokens.admin })).json();
check('admin 能读全部四通道', JSON.stringify([...new Set(admin.messages.map((m) => m.channel))].sort()) === JSON.stringify(['boss', 'dsh', 'team', 'wb']), channelsOf(admin));

const page = await (await get('/')).text();
check('页面注入 internal token', page.includes('name="room-token" content="' + tokens.internal + '"'));
check('页面四频道页签都在', ['全体', '内勤', '外协', '老板'].every((x) => page.includes(x)));

const inboxNoToken = await (await get('/api/inbox?name=阿策')).json();
check('无 token inbox 不含 boss/dsh', !inboxNoToken.messages.some((m) => m.channel === 'boss' || m.channel === 'dsh'));

check('filterMessagesByTier 纯函数', filterMessagesByTier([{ channel: 'boss' }, { channel: 'team' }, { channel: 'dsh' }, { channel: 'wb' }], 'guest').length === 2);
check('tierOf 读 token 文件', tierOf({ headers: { 'x-room-token': tokens.admin } }) === 'admin');

const badResults = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - badResults.length) + '/' + results.length + ' 通过');
process.exit(badResults.length ? 1 : 0);
