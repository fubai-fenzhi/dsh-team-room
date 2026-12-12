/**
 * wake.mjs —— 把 coordination-bridge 的唤醒逻辑并进 team-room（0.2.0）
 *
 * 与桥的区别：不再 HTTP 轮询房间，直接读 state（同一份 state.json / 同一进程），
 * 少一跳网络、少一个插件、版本不再漂移。
 *
 * 语义照搬桥：
 *   · 只叫「已绑定 sessionId」的成员，没绑定不叫（避免拉起无关会话）
 *   · idle / inactive / 空状态都算可唤醒；running 不叫
 *   · 每条消息只叫一次（per-member 记最新已唤醒 id）
 *   · 每分钟最多 6 次
 *   · 拿不到 agents 服务 → 只做房间、只打一次日志，不崩
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { normalize } from './legacy-room.mjs';

// 关键：必须造一条真正的 user message。桥用 @deepseek-ai/dsh-llm 的 createUserMessage；
// 早先直接 agent.followup({ text }) 是错的——调用不报错，但会话不会被真正唤醒（4 次没人回）。
let createUserMessage;
try {
  const llm = await import('@deepseek-ai/dsh-llm');
  createUserMessage = llm.createUserMessage;
} catch {
  createUserMessage = undefined;
}

export function makeMessage(text) {
  const source = { kind: 'team-room' };
  if (typeof createUserMessage === 'function') {
    try {
      return createUserMessage({ content: [{ type: 'text', text }], source });
    } catch {
      /* 落到兜底对象 */
    }
  }
  return { id: randomUUID(), role: 'user', time: Date.now(), content: [{ type: 'text', text }], source };
}

export const WAKE_STATUSES = new Set(['idle', 'inactive', '']);

/** 2026-12-12 0.9.7：老板在 boss 或全体 team 的 human 新消息自动当 @阿衡（只阿衡，不叫别人）。 */
export const BOSS_HUMAN_AUTO_WAKE = '阿衡';

function isBossHuman(message) {
  const channel = String(message?.channel ?? '');
  return (channel === 'boss' || channel === 'team') && String(message?.from ?? '') === 'human';
}

/** 与房间 /api/inbox 同一条规则：@ 我 或 @全体成员，且未被自己读过，且不是自己发的 */
/**
 * 消息安全校验（2026-11-28 事故的硬防线）：
 * 0.2.0 用 followup({text}) 写出的消息没有 producer-owned source，
 * DSH v4 会整条拒收 → **整个会话打不开**（当天坏了 11 个会话）。
 * 所以：不合格就不发，宁可漏叫一次，也不能再写坏会话。
 */
export function isSafeMessage(message) {
  if (!message || typeof message !== 'object') return false;
  if (message.role !== 'user') return false;
  if (!Array.isArray(message.content) || message.content.length === 0) return false;
  const source = message.source;
  if (!source || typeof source !== 'object') return false;
  if (typeof source.kind !== 'string' || !source.kind) return false;
  return true;
}

export function forMeFor(rawState, name) {
  // 必须和房间用同一份 normalize：房间会按正文重算 mentions，
  // 直接信任存档里的 mentions 字段会和 /api/inbox 判得不一样（测试抓到过）。
  const state = normalize(rawState && typeof rawState === 'object' ? rawState : {});
  const seen = Number(state?.seen?.[name] ?? 0);
  const out = [];
  for (const message of Array.isArray(state?.messages) ? state.messages : []) {
    if (String(message.from) === String(name)) continue;
    const mentions = Array.isArray(message.mentions) ? message.mentions : [];
    const bossHumanAuto = String(name) === BOSS_HUMAN_AUTO_WAKE && isBossHuman(message);
    if (!mentions.includes(name) && !mentions.includes('全体成员') && !bossHumanAuto) continue;
    if ((Number(message.id) || 0) <= seen) continue;
    out.push(message);
  }
  return out;
}

export function isWakeable(agent) {
  return WAKE_STATUSES.has(String(agent?.status ?? ''));
}

export function clip(text, max = 240) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max) + '…' : s;
}

export function mentionText(member, messages, room = 'http://127.0.0.1:3099') {
  const lines = messages.slice(-6).map((m) => '#' + m.id + ' ' + m.from + '：' + clip(m.text)).join('\n');
  return '【协作室·群里点名你了】\n' + lines + '\n\n' +
    '你是「' + member.name + '」。回复：POST ' + room + '/api/message {"from":"' + member.name +
    '","text":"<回复>"}，然后 POST ' + room + '/api/seen {"name":"' + member.name + '"}。' +
    '说清怎么处理 / 什么时候做 / 卡在哪。';
}

export function readStateFile(stateFile) {
  try {
    return normalize(JSON.parse(readFileSync(stateFile, 'utf8')));
  } catch {
    return null;
  }
}

/**
 * 起一个唤醒循环。返回 { stop, tickNow, stats }
 * options: { ctx, stateFile, logFile, pollMs = 30000, maxPerMinute = 6, room }
 */
export function startWakeLoop(options = {}) {
  const {
    ctx, stateFile, logFile, pollMs = 30000, maxPerMinute = 6,
    room = 'http://127.0.0.1:3099',
    // 默认 false：只算、只记日志，不真叫。
    // 桥还在跑时必须保持 false（阿衡 #588：桥在，0.2.0 只写日志对账）；
    // 确认无误、桥下线后再把 config.wakeEnabled 设 true 一次切换。
    wakeEnabled = false,
    makeMessageImpl = makeMessage,
  } = options;

  const woken = new Map();      // memberName -> 最新已唤醒 message id
  let wakeTimes = [];
  let stopped = false;
  let degradedLogged = false;
  const stats = { ticks: 0, wakes: 0, skipped: 0, rateLimited: 0, errors: 0 };

  function log(event, data = {}) {
    const line = JSON.stringify({ at: new Date().toISOString(), event, ...data });
    if (logFile) {
      try { appendFileSync(logFile, line + '\n', 'utf8'); } catch { /* 日志失败不影响房间 */ }
    }
  }

  function agentsService() {
    try {
      const agents = ctx?.get?.('agents') ?? ctx?.agents;
      if (!agents || typeof agents.list !== 'function') return null;
      return agents;
    } catch {
      return null;
    }
  }

  // 限流：广播会在一轮里点到所有人，全局 6 次/分钟会把后排成员全饿死（线上已出现 rate_limited）。
  // 改成：每成员每分钟最多 1 次 + 全局额度取 max(配置值, 成员数)，既防刷屏又不漏人。
  const memberTimes = new Map();
  function allowWake(memberName, memberCount) {
    const now = Date.now();
    wakeTimes = wakeTimes.filter((at) => now - at < 60000);
    const mine = (memberTimes.get(memberName) || []).filter((at) => now - at < 60000);
    memberTimes.set(memberName, mine);
    if (mine.length >= 1) return false;
    const budget = Math.max(maxPerMinute, memberCount);
    return wakeTimes.length < budget;
  }

  async function tick() {
    if (stopped) return stats;
    stats.ticks += 1;
    const state = readStateFile(stateFile);
    if (!state) { log('state_unreadable', { stateFile }); return stats; }

    const agents = agentsService();
    if (!agents) {
      if (!degradedLogged) {
        degradedLogged = true;
        log('degraded_no_agents', { note: '拿不到 agents 服务，只提供房间，不唤醒' });
      }
      return stats;
    }

    let list = [];
    try {
      list = agents.list() || [];
    } catch (error) {
      stats.errors += 1;
      log('agents_list_failed', { error: String(error) });
      return stats;
    }

    const byId = new Map(list.map((agent) => [String(agent?.id), agent]));
    for (const member of Array.isArray(state.members) ? state.members : []) {
      // 缺口必须可归因（阿衡验收口径）：未绑定 / 未加载 / 状态不可唤醒，都要留一行
      if (!member?.sessionId) {
        stats.skipped += 1;
        log('wake_skipped', { member: member?.name, reason: 'not_bound', note: '名册里没有 sessionId' });
        continue;
      }
      const agent = byId.get(String(member.sessionId));
      if (!agent) {
        stats.skipped += 1;
        log('wake_skipped', { member: member.name, session: String(member.sessionId), reason: 'no_agent',
          note: '宿主里没有这个会话（未加载/已关闭）' });
        continue;
      }
      if (!isWakeable(agent)) {
        stats.skipped += 1;
        log('wake_skipped', { member: member.name, session: String(member.sessionId),
          reason: 'status', status: String(agent.status ?? ''), note: '正在运行，不打断' });
        continue;
      }

      const messages = forMeFor(state, member.name);
      if (!messages.length) continue;
      const newest = messages.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);
      if ((woken.get(member.name) ?? 0) >= newest) continue;

      const memberCount = (Array.isArray(state.members) ? state.members : []).length;
      if (!allowWake(member.name, memberCount)) {
        stats.rateLimited += 1;
        // 带上 messageIds：这样「这条广播限了谁」也能按消息归因（之前缺这个字段，只能靠时间窗近似）
        log('rate_limited', { member: member.name, budget: Math.max(maxPerMinute, memberCount),
          messageIds: messages.map((m) => m.id) });
        continue;
      }

      const statusBefore = String(agent.status ?? '');
      const text = mentionText(member, messages, room);

      if (!wakeEnabled) {
        stats.planned = (stats.planned || 0) + 1;
        woken.set(member.name, newest);   // 干跑也推进水位，避免日志每 30 秒刷同一条
        log('wake_planned', { kind: 'mention', member: member.name, session: String(member.sessionId),
          status: statusBefore, messageIds: messages.map((m) => m.id),
          note: 'wakeEnabled=false，只记录不唤醒' });
        continue;
      }

      const built = makeMessageImpl(text);
      if (!isSafeMessage(built)) {
        stats.refused = (stats.refused || 0) + 1;
        log('wake_refused_bad_message', { member: member.name, session: String(member.sessionId),
          note: '消息不合格（缺 role:user / content[] / source.kind），拒绝发送以免写坏会话',
          shape: { role: built && built.role, hasContent: Array.isArray(built && built.content), source: built && built.source } });
        continue;
      }

      try {
        agent.followup(built);
        wakeTimes.push(Date.now());
        memberTimes.set(member.name, [...(memberTimes.get(member.name) || []), Date.now()]);
        woken.set(member.name, newest);
        stats.wakes += 1;
        log('wake', { kind: 'mention', member: member.name, session: String(member.sessionId),
          agent: String(agent.id), status: statusBefore, messageIds: messages.map((m) => m.id), result: 'ok' });
      } catch (error) {
        stats.errors += 1;
        log('wake_failed', { member: member.name, session: String(member.sessionId), error: String(error) });
      }
    }
    return stats;
  }

  const timer = setInterval(() => { tick().catch(() => {}); }, Math.max(1000, pollMs));
  if (typeof timer.unref === 'function') timer.unref();

  return {
    tickNow: tick,
    stats,
    stop() { stopped = true; clearInterval(timer); },
  };
}

export function wakeLogPath(dir) {
  return join(dir, 'wake.log');
}