/**
 * wake.test.mjs —— 唤醒逻辑（0.2.0 合并桥）的离线测试
 * 重点：forMe 规则必须与房间 /api/inbox 一致（拿真 handler 对比）
 */
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { forMeFor, isWakeable, isSafeMessage, mentionText, startWakeLoop, makeMessage, WAKE_STATUSES } from '../lib/wake.mjs';
import { configure, handle } from '../lib/legacy-room.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const dir = mkdtempSync(join(tmpdir(), 'wake-'));
const now = new Date().toISOString();
const state = {
  messages: [
    { id: 1, from: 'human', text: '大家好', mentions: ['全体成员'], at: now },
    { id: 2, from: '阿衡', text: '@拾遗 这条给你', mentions: ['拾遗'], at: now },
    { id: 3, from: '拾遗', text: '自己发的', mentions: ['拾遗'], at: now },
    { id: 4, from: '阿衡', text: '泛指：未读@和已读回执', mentions: [], at: now },
  ],
  tasks: [], releases: [], activities: [],
  members: [{ name: '拾遗', sessionId: 'session-a', role: 'dev' }, { name: '青禾', sessionId: 'session-b' }],
  seen: { 拾遗: 0, 青禾: 0 }, nextId: 5,
};
const stateFile = join(dir, 'state.json');
writeFileSync(stateFile, JSON.stringify(state), 'utf8');
configure({ dir });

// 1) forMe 规则与房间 /api/inbox 一致
const mine = forMeFor(state, '拾遗').map((m) => m.id).sort((a, b) => a - b);
const res = await handle_inbox('拾遗');
function handle_inbox(name) {
  return new Promise(async (resolve) => {
    const req = { method: 'GET', url: '/api/inbox?name=' + encodeURIComponent(name), headers: {}, async *[Symbol.asyncIterator]() {} };
    const chunks = [];
    let done;
    const finished = new Promise((r) => { done = r; });
    const r = {
      writeHead(code, h) { this.code = code; }, setHeader() {},
      write(c) { chunks.push(Buffer.from(c)); }, end(c) { if (c) chunks.push(Buffer.from(c)); done(); },
    };
    await handle(req, r);
    await finished;
    resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  });
}
// 房间 /api/inbox 返回的是「最近窗口 + 每条 forMe 标记」，不是过滤后的列表
const roomIds = (res.messages || []).filter((m) => m.forMe).map((m) => m.id).sort((a, b) => a - b);
check('forMe 与 /api/inbox 一致（都取 forMe=true）', JSON.stringify(mine) === JSON.stringify(roomIds),
  'mine=' + mine + ' room=' + roomIds);

check('已读水位之后才算', forMeFor({ ...state, seen: { 拾遗: 2 } }, '拾遗').length === 0);
check('自己发的不算', !mine.includes(3));
check('泛指 @ 不算', !mine.includes(4));

// 0.9.6：老板频道 human 无 @ 也当 @阿衡；只阿衡，不叫别人；wb 不触发
const bossHumanState = {
  ...state,
  messages: [{ id: 30, from: 'human', channel: 'boss', text: 'P-026 选 B', mentions: [], at: now }],
  seen: { 阿衡: 0, 拾遗: 0 },
};
check('boss human 无 @ → 唤醒阿衡', forMeFor(bossHumanState, '阿衡').map((m) => m.id).join(',') === '30');
check('boss human 无 @ → 不唤醒其他人', forMeFor(bossHumanState, '拾遗').length === 0);
const teamHumanState = {
  ...state,
  messages: [{ id: 32, from: 'human', channel: 'team', text: '全体里说一句', mentions: [], at: now }],
  seen: { 阿衡: 0, 拾遗: 0 },
};
check('team human 无 @ → 也只唤醒阿衡', forMeFor(teamHumanState, '阿衡').map((m) => m.id).join(',') === '32'
  && forMeFor(teamHumanState, '拾遗').length === 0);
const wbGuestState = {
  ...state,
  messages: [{ id: 31, from: '阿策', channel: 'wb', text: '外协无 @', mentions: [], at: now }],
  seen: { 阿衡: 0 },
};
check('外协 wb 无 @ 不触发', forMeFor(wbGuestState, '阿衡').length === 0);

// 2) 可唤醒状态
check('idle/inactive/空 可唤醒', ['idle', 'inactive', ''].every((s) => isWakeable({ status: s })));
check('running 不叫', !isWakeable({ status: 'running' }));

// 3) 唤醒循环：只叫已绑定 + 同一消息不重复 + 限流
const wokenTo = [];
const follows = [];
const fakeAgents = {
  list: () => [
    { id: 'session-a', status: 'inactive', followup: (msg) => { follows.push(['session-a', msg]); } },
    { id: 'session-b', status: 'running', followup: (msg) => { follows.push(['session-b', msg]); } },
    { id: 'session-c', status: 'idle', followup: (msg) => { follows.push(['session-c', msg]); } }, // 没绑定，不该被叫
  ],
};
const ctx = { get: (k) => (k === 'agents' ? fakeAgents : undefined) };
// 先验干跑：默认 wakeEnabled=false，只记日志、不调用 followup（桥在时必须这样）
const dryLoop = startWakeLoop({ ctx, stateFile, logFile: join(dir, 'wake_dry.log'), pollMs: 3600000 });
await dryLoop.tickNow();
const dryLog = readFileSync(join(dir, 'wake_dry.log'), 'utf8').trim().split('\n').map((x) => JSON.parse(x));
check('默认干跑：不真叫', follows.length === 0 && dryLog.some((l) => l.event === 'wake_planned'),
  'events=' + dryLog.map((l) => l.event).join(','));
const dryPlanned = dryLog.filter((l) => l.event === 'wake_planned');
check('干跑日志记录的是唤醒前状态', dryPlanned.length > 0 && dryPlanned.every((l) => l.status !== 'running'),
  'planned=' + dryPlanned.map((l) => l.status).join(','));
dryLoop.stop();

const loop = startWakeLoop({ ctx, stateFile, logFile: join(dir, 'wake.log'), pollMs: 3600000, wakeEnabled: true });

await loop.tickNow();
const log1 = readFileSync(join(dir, 'wake.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check('只唤醒已绑定且状态可唤醒的成员', follows.length === 1 && follows[0][0] === 'session-a',
  'followup=' + JSON.stringify(follows.map((f) => f[0])));
const msg = follows[0] && follows[0][1];
const flat = JSON.stringify(msg || {});
check('消息是 user message（role/content 数组）', msg && msg.role === 'user' && Array.isArray(msg.content),
  'role=' + (msg && msg.role) + ' content=' + (msg && Array.isArray(msg.content)));
check('唤醒文案含消息内容', flat.includes('#2'), flat.slice(0, 80));
check('running 的成员没被叫（只留 skip 行）',
  !log1.some((l) => l.event === 'wake' && l.member === '青禾') && log1.some((l) => l.event === 'wake_skipped' && l.member === '青禾'),
  'events=' + log1.filter((l) => l.member === '青禾').map((l) => l.event).join(','));
check('没绑定的 session 没被叫', !log1.some((l) => l.session === 'session-c'));
check('wake.log 记实际发给的 agent id（不是照抄 roster）',
  log1.some((l) => l.event === 'wake' && l.member === '拾遗' && l.agent === 'session-a'),
  'wake=' + JSON.stringify(log1.find((l) => l.event === 'wake') || {}));

await loop.tickNow();
const log2 = readFileSync(join(dir, 'wake.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check('同一条消息不重复唤醒', log2.filter((l) => l.event === 'wake').length === log1.filter((l) => l.event === 'wake').length,
  'wakes=' + log2.filter((l) => l.event === 'wake').length);

loop.stop();

// 4) 没有 agents 服务 → 降级不崩
const loop2 = startWakeLoop({ ctx: { get: () => undefined }, stateFile, logFile: join(dir, 'wake2.log'), pollMs: 3600000 });
const st = await loop2.tickNow();
const log3 = readFileSync(join(dir, 'wake2.log'), 'utf8').trim();
check('无 agents 服务：降级不崩', log3.includes('degraded_no_agents'), JSON.stringify(st));
loop2.stop();

// 5) 事故防线：不合格消息必须被拒绝，不能发出去（0.2.0 就是这么坏掉 11 个会话的）
check('makeMessage 产出合格消息', isSafeMessage(makeMessage('测试')));
check('裸 {text} 判为不合格', !isSafeMessage({ text: 'hi' }));
check('缺 source 判为不合格', !isSafeMessage({ role: 'user', content: [{ type: 'text', text: 'x' }] }));
check('缺 role 判为不合格', !isSafeMessage({ content: [{ type: 'text', text: 'x' }], source: { kind: 'k' } }));

const followsBad = [];
const ctxBad = {
  get: (k) => (k === 'agents' ? {
    list: () => [{ id: 'session-a', status: 'inactive', followup: (m) => followsBad.push(m) }],
  } : undefined),
};
const loopBad = startWakeLoop({
  ctx: ctxBad, stateFile, logFile: join(dir, 'wake_bad.log'), pollMs: 3600000, wakeEnabled: true,
  makeMessageImpl: () => ({ text: '坏消息' }),   // 模拟 0.2.0 那种构造
});
await loopBad.tickNow();
const badLog = readFileSync(join(dir, 'wake_bad.log'), 'utf8').trim();
check('不合格消息被拒绝、未调用 followup', followsBad.length === 0 && badLog.includes('wake_refused_bad_message'),
  'followup=' + followsBad.length + ' log=' + badLog.slice(0, 60));
loopBad.stop();

// 6) 限流：广播时不能饿死后排成员（线上出现过 rate_limited）
const many = [];
for (let i = 0; i < 12; i += 1) many.push({ name: 'm' + i, sessionId: 's' + i });
// 广播消息：正文里 @全体成员（normalize 会按正文重算 mentions，所以必须写在正文里）
const stateMany = {
  ...state,
  members: many,
  messages: [{ id: 10, from: 'human', text: '@全体成员 集合', mentions: [], at: now }],
  seen: Object.fromEntries(many.map((m) => [m.name, 0])),
};
const manyFile = join(dir, 'state_many.json');
writeFileSync(manyFile, JSON.stringify(stateMany), 'utf8');
const wokeMany = [];
const agentsMany = { list: () => many.map((m) => ({ id: m.sessionId, status: 'idle', followup: () => wokeMany.push(m.name) })) };
const loopMany = startWakeLoop({
  ctx: { get: (k) => (k === 'agents' ? agentsMany : undefined) },
  stateFile: manyFile, logFile: join(dir, 'wake_many.log'), pollMs: 3600000, wakeEnabled: true,
  maxPerMinute: 6,
});
await loopMany.tickNow();
check('广播一轮能叫到所有成员（不被全局额度饿死）', wokeMany.length === 12, 'woke=' + wokeMany.length + '/12');

// 同一成员一分钟内不会被叫第二次
await loopMany.tickNow();
check('同一成员一分钟内只叫一次', wokeMany.length === 12, 'woke=' + wokeMany.length);
loopMany.stop();

// 7) 缺口归因：每个没叫到的人都必须有 skip 行 + 原因
const mixedState = {
  ...state,
  members: [
    { name: '在跑', sessionId: 's-run' },
    { name: '没加载', sessionId: 's-ghost' },
    { name: '没绑定' },
    { name: '可叫', sessionId: 's-idle' },
  ],
  messages: [{ id: 20, from: 'human', text: '@全体成员 集合', mentions: [], at: now }],
  seen: { 在跑: 0, 没加载: 0, 没绑定: 0, 可叫: 0 },
};
const mixedFile = join(dir, 'state_mixed.json');
writeFileSync(mixedFile, JSON.stringify(mixedState), 'utf8');
const wokeMixed = [];
const loopMixed = startWakeLoop({
  ctx: { get: (k) => (k === 'agents' ? { list: () => [
    { id: 's-run', status: 'running', followup: () => wokeMixed.push('run') },
    { id: 's-idle', status: 'idle', followup: () => wokeMixed.push('idle') },
  ] } : undefined) },
  stateFile: mixedFile, logFile: join(dir, 'wake_mixed.log'), pollMs: 3600000, wakeEnabled: true,
});
await loopMixed.tickNow();
const mixedLog = readFileSync(join(dir, 'wake_mixed.log'), 'utf8').trim().split('\n').map((x) => JSON.parse(x));
const skips = mixedLog.filter((l) => l.event === 'wake_skipped').map((l) => l.member + ':' + l.reason);
check('每个缺口都有 skip 行与原因', skips.length === 3, skips.join(', '));
check('skip 原因覆盖 未绑定/未加载/运行中',
  skips.includes('没绑定:not_bound') && skips.includes('没加载:no_agent') && skips.includes('在跑:status'),
  skips.join(', '));
check('可唤醒的那个被叫到', wokeMixed.length === 1 && wokeMixed[0] === 'idle', JSON.stringify(wokeMixed));
loopMixed.stop();

// 8) 文案
const text = mentionText({ name: '拾遗' }, [state.messages[1]]);
check('唤醒文案含 @ 内容与回话指引', text.includes('群里点名你了') && text.includes('/api/message') && text.includes('拾遗'));

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);