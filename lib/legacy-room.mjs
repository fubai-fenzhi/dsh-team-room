import { createServer } from 'node:http';
import { appendFileSync, closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { acquireLock, releaseLock } from './lock.mjs';

import { PAGE, renderPage } from './page.mjs';
import { renderViewsPage } from './views.mjs';
import { renderHomePage, APP_VERSION, BUILTIN_VERSIONS } from './home.mjs';
import { buildSchedulesData } from './schedules.mjs';

let PORT = Number(process.env.COORD_PORT ?? 3099);
let HOST = process.env.COORD_HOST ?? '127.0.0.1';

// state lives next to this file, so it does not matter which directory the process was started from
const HERE = dirname(fileURLToPath(import.meta.url));
let STATE_DIR = process.env.COORD_DIR ?? HERE;
let STATE_FILE = join(STATE_DIR, 'state.json');

let STATE_BAK = join(STATE_DIR, 'state.bak.json');

// 发布请求的类型（0.4.0）；旧记录没有 kind → 一律按 plugin 展示（向后兼容）
export const RELEASE_KINDS = new Set(['plugin', 'video', 'comment', 'post', 'card', 'market']);

/** 只读解析发布台账：优先 PUBLISH-LEDGER.jsonl，其次 Markdown 表。 */
export function readPublishLedger() {
  const jsonl = join(STATE_DIR, 'PUBLISH-LEDGER.jsonl');
  if (existsSync(jsonl)) {
    const items = [];
    for (const line of readFileSync(jsonl, 'utf8').split('\n')) {
      const text = line.replace(/^\uFEFF/, '').trim();
      if (!text) continue;
      try { items.push(JSON.parse(text)); } catch { /* 坏行跳过，不影响其它 */ }
    }
    return items;
  }
  const md = join(STATE_DIR, 'PUBLISH-LEDGER.md');
  if (!existsSync(md)) return [];
  const items = [];
  for (const line of readFileSync(md, 'utf8').split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (!/^P-\d+$/i.test(cells[0])) continue; // 只认 P-xxx 行（表头/分隔行自然跳过）
    items.push({
      id: cells[0],
      kind: cells[1] || 'post',
      target: cells[2] || '',
      content: cells[3] || '',
      evidence: cells[4] || '',
      approver: cells[5] || '',
      status: cells[6] || '',
    });
  }
  return items;
}

mkdirSync(STATE_DIR, { recursive: true });

function emptyState() {
  return { messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 };
}

// 通道白名单：team=全体 / boss=老板频道 / dsh=内勤 / wb=外协；非法值一律回 team。
export const CHANNELS = Object.freeze(['team', 'boss', 'dsh', 'wb']);
const CHANNEL_SET = new Set(CHANNELS);
export function normalizeChannel(raw) {
  const value = String(raw ?? 'team').trim().toLowerCase();
  return CHANNEL_SET.has(value) ? value : 'team';
}

// 0.6.3 读权限三档：guest（无/未知 token）= 外部；internal = 我们；admin = 阿衡。
// 页面渲染时由服务端注入 internal token；其他调用方用 x-room-token 头。
const TIER_READ = {
  guest: ['team', 'wb'],
  // 0.9.5：internal 可发 wb（TIER_SEND）却读不到 wb，属不对称 bug；补上读取。
  internal: ['team', 'dsh', 'boss', 'wb'],
  admin: ['team', 'dsh', 'boss', 'wb'],
};
const TIER_SEND = {
  guest: ['team', 'wb'],
  internal: ['team', 'dsh', 'boss', 'wb'],
  admin: ['team', 'dsh', 'boss', 'wb'],
};
export function readRoomTokens() {
  try { return JSON.parse(readFileSync(join(STATE_DIR, 'room-tokens.json'), 'utf8')); } catch { return {}; }
}
export function tierOf(req) {
  const token = String(req?.headers?.['x-room-token'] ?? '').trim();
  if (!token) return 'guest';
  const tokens = readRoomTokens();
  if (tokens.admin && token === tokens.admin) return 'admin';
  if (tokens.internal && token === tokens.internal) return 'internal';
  return 'guest';
}
export function channelsForTier(tier, mode = 'read') {
  const table = mode === 'send' ? TIER_SEND : TIER_READ;
  return table[tier] || table.guest;
}
/** 按档位过滤消息（boss/dsh 只有 internal/admin 能读）。 */
export function filterMessagesByTier(messages, tier) {
  const allowed = new Set(channelsForTier(tier, 'read'));
  return messages.filter((message) => allowed.has(normalizeChannel(message.channel)));
}
// @ 前面必须是行首、空白或中文标点：中文里"未读@和已读回执"这种写法不能算点名。
// 0.5.3：支持「@停云你还有什么任务」这类无空格写法——token 以真实成员名为前缀时按最长前缀记该成员。
export function parseMentions(text, names = []) {
  const found = new Set();
  const known = [...new Set((Array.isArray(names) ? names : []).map((name) => String(name ?? '').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  const pattern = /(^|[\s，。、；：！？,.;:!?])@([^\s@，。！？、：；,.!?:;]+)/g;
  let match;
  while ((match = pattern.exec(String(text ?? '')))) {
    const token = match[2];
    const prefix = known.find((name) => token.startsWith(name));
    found.add(prefix || token);
  }
  return [...found];
}

export function normalize(state) {
  const safe = { ...emptyState(), ...(state && typeof state === 'object' ? state : {}) };
  for (const key of ['messages', 'tasks', 'releases', 'activities', 'members']) {
    if (!Array.isArray(safe[key])) safe[key] = [];
  }
  if (!safe.seen || typeof safe.seen !== 'object' || Array.isArray(safe.seen)) safe.seen = {};
  const knownMembers = new Set(safe.members.map((member) => member.name));
  for (const message of safe.messages) {
    // 每次都按最新规则重算；只保留真实成员（或 @全体成员），避免 "@我 一条" 这类口头 @ 造出幽灵收件人
    message.mentions = parseMentions(message.text, safe.members.map((member) => member.name)).filter(
      (name) => name === '全体成员' || knownMembers.has(name),
    );
    // 频道：team（团队群，默认）/ boss（阿衡 → 老板的简报，不进群聊、不触发团队唤醒）
    message.channel = normalizeChannel(message.channel);
  }
  // ids are shared by every collection: after a hand edit or restore, never hand out one twice
  const maxId = [...safe.messages, ...safe.tasks, ...safe.releases, ...safe.activities]
    .reduce((max, item) => Math.max(max, Number(item?.id) || 0), 0);
  safe.nextId = Math.max(1, Number(safe.nextId) || 1, maxId + 1);
  return safe;
}

// 0.8.0「房间即记忆」：在线 2,000 + 按月存档 + 每 50 条滚动摘要（规则提取，不调模型）。
const ROOM_RECENT = (() => {
  const n = Number(process.env.ROOM_RECENT ?? 2000);
  return Number.isInteger(n) && n >= 100 ? n : 2000;
})();
const SUMMARY_EVERY = 50;
const MAX_SUMMARY = 300;

function archiveDir() { return join(STATE_DIR, 'room-archive'); }
function archiveMonth(at) {
  const parsed = Date.parse(String(at ?? ''));
  const date = new Date((Number.isFinite(parsed) ? parsed : Date.now()) + 8 * 3600 * 1000);
  return date.toISOString().slice(0, 7);
}
export function appendArchive(messages = []) {
  if (!messages.length) return 0;
  mkdirSync(archiveDir(), { recursive: true });
  const groups = new Map();
  for (const message of messages) {
    const month = archiveMonth(message.at);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(message);
  }
  let count = 0;
  for (const [month, list] of groups) {
    appendFileSync(join(archiveDir(), month + '.jsonl'), list.map((m) => JSON.stringify(m)).join('\n') + '\n', 'utf8');
    count += list.length;
  }
  return count;
}

export function summarizeBatch(batch = []) {
  const froms = new Map();
  const tasks = new Set();
  const conclusions = [];
  const open = [];
  for (const message of batch) {
    const text = String(message.text ?? '');
    froms.set(message.from, (froms.get(message.from) || 0) + 1);
    for (const match of text.match(/#\d{3,}/g) || []) tasks.add(match);
    if (/结论|决定|已修|已发|PASS|完成|闭环|上线/.test(text)) conclusions.push(text.replace(/\s+/g, ' ').slice(0, 60));
    if (/未决|待定|卡住|blocked|待拍板|等批/.test(text)) open.push(text.replace(/\s+/g, ' ').slice(0, 60));
  }
  const active = [...froms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => name + ' ' + n).join('、');
  const month = archiveMonth(batch[0]?.at);
  let text = month + '：' + batch.length + ' 条' + (active ? '；活跃 ' + active : '');
  if (tasks.size) text += '；任务 ' + [...tasks].slice(0, 5).join('、');
  if (conclusions.length) text += '；结论：' + conclusions.slice(-2).join('；');
  if (open.length) text += '；未决：' + open.slice(-2).join('；');
  return text.slice(0, MAX_SUMMARY);
}

/** 超出在线窗口的消息按月追加存档，并每 50 条生成滚动摘要；返回移除数量。 */
export function trimStateMessages(state, { recent = ROOM_RECENT, summaryEvery = SUMMARY_EVERY } = {}) {
  const messages = Array.isArray(state.messages) ? state.messages.slice().sort((a, b) => Number(a.id) - Number(b.id)) : [];
  if (messages.length <= recent) return { removed: 0, archived: 0 };
  const removed = messages.slice(0, messages.length - recent);
  state.messages = messages.slice(-recent);
  appendArchive(removed);
  state.summaries = Array.isArray(state.summaries) ? state.summaries : [];
  for (let i = 0; i < removed.length; i += summaryEvery) {
    const batch = removed.slice(i, i + summaryEvery);
    if (batch.length) state.summaries.push(summarizeBatch(batch));
  }
  if (state.summaries.length > 200) state.summaries = state.summaries.slice(-200);
  return { removed: removed.length, archived: removed.length };
}

/** 读全部按月存档（按月份升序；损坏行跳过，不影响其它文件）。 */
export function readArchiveMessages() {
  const dir = archiveDir();
  if (!existsSync(dir)) return [];
  const out = [];
  for (const file of readdirSync(dir).filter((name) => /^\d{4}-\d{2}\.jsonl$/.test(name)).sort()) {
    let raw = '';
    try { raw = readFileSync(join(dir, file), 'utf8'); } catch { continue; }
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        out.push({ ...parsed, channel: normalizeChannel(parsed.channel), mentions: Array.isArray(parsed.mentions) ? parsed.mentions : [] });
      } catch { /* skip corrupt line */ }
    }
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

// 不在模块加载时写文件：插件被 import 的那一刻还不知道 coordinationDir，
// 直接写会把 state.json 落到包目录里（npm 装出来的目录可能只读）。
let stateReady = false;

/** 原子写：唯一临时名 + fsync + rename，进程崩溃不会留下半截文件。 */
export function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  const fd = openSync(tmp, 'w');
  try {
    writeSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameSync(tmp, file);
  } catch (error) {
    try { unlinkSync(tmp); } catch { /* best effort */ }
    throw error;
  }
}

// 单写锁状态（0.9.2）：一个目录只允许一个写实例；第二个实例只读 + 页面告警。
const writeLock = { readOnly: false, holder: null, dir: '' };
function acquireStateLock(dir) {
  if (writeLock.dir && writeLock.dir !== dir) releaseLock(writeLock.dir);
  let result;
  try {
    result = acquireLock(dir);
  } catch (error) {
    // 目录不可写（只读盘 / 沙箱）时无法建锁；沿用旧的无锁写，不让页面启动崩掉。
    console.warn('[team-room] 无法创建写锁（' + (error?.code || 'ERR') + '）：' + String(error?.message ?? error) + '；降级为无锁写');
    writeLock.readOnly = false;
    writeLock.holder = null;
    writeLock.dir = dir;
    return writeLock;
  }
  writeLock.readOnly = !result.ok;
  writeLock.holder = result.holder ?? null;
  writeLock.dir = dir;
  if (writeLock.readOnly) {
    console.warn('[team-room] 只读模式：另一个实例持有写锁（pid ' + (writeLock.holder?.pid ?? '?') + '）');
  }
  return writeLock;
}
export function isReadOnly() {
  return writeLock.readOnly;
}
export function lockStatus() {
  return { readOnly: writeLock.readOnly, holder: writeLock.holder, dir: writeLock.dir };
}
process.once('exit', () => {
  if (writeLock.dir) releaseLock(writeLock.dir);
});

function ensureReady() {
  if (stateReady) return;
  mkdirSync(STATE_DIR, { recursive: true });
  if (!existsSync(STATE_FILE)) {
    writeFileAtomic(STATE_FILE, JSON.stringify(emptyState(), null, 2));
  }
  stateReady = true;
  // 0.8.0 迁移：历史遗留的超大 state.json 在首次启动时按新窗口归档，不等下一条消息。
  try {
    const state = readState();
    if (state.messages.length > ROOM_RECENT) {
      trimStateMessages(state);
      writeState(state);
    }
  } catch { /* migration is best effort; normal request path still trims on write */ }
}

function readState() {
  try {
    return normalize(JSON.parse(readFileSync(STATE_FILE, 'utf8')));
  } catch (error) {
    // never silently drop history: quarantine the bad file, then fall back to the last good copy
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const quarantined = join(STATE_DIR, `state.corrupt-${stamp}.json`);
    try {
      renameSync(STATE_FILE, quarantined);
      console.error(`[state] unreadable (${error.message}); moved to ${quarantined}`);
    } catch {
      /* file may already be gone */
    }
    if (existsSync(STATE_BAK)) {
      try {
        const restored = normalize(JSON.parse(readFileSync(STATE_BAK, 'utf8')));
        writeFileAtomic(STATE_FILE, JSON.stringify(restored, null, 2));
        console.error('[state] restored from state.bak.json');
        return restored;
      } catch {
        /* fall through to a fresh state */
      }
    }
    const fresh = normalize(emptyState());
    writeFileAtomic(STATE_FILE, JSON.stringify(fresh, null, 2));
    return fresh;
  }
}

function writeState(state) {
  const safe = normalize(state);
  if (existsSync(STATE_FILE)) {
    try {
      copyFileSync(STATE_FILE, STATE_BAK);
    } catch {
      /* backup is best effort */
    }
  }
  writeFileAtomic(STATE_FILE, JSON.stringify(safe, null, 2));
  return safe;
}

// 名册：谁登记了、正在做什么、最近做完什么、多久没汇报
function rosterOf(state) {
  const entries = new Map();
  for (const member of state.members) {
    entries.set(member.name, {
      ...member,
      current: null,
      inProgress: [],
      recentDone: [],
      lastReportAt: member.updatedAt ?? null,
      silentSec: null,
    });
  }

  for (const activity of state.activities) {
    const entry = entries.get(activity.from);
    if (!entry) continue;
    if (!entry.current || activity.id > entry.current.id) entry.current = activity;
    if (!entry.lastReportAt || activity.at > entry.lastReportAt) entry.lastReportAt = activity.at;
    if (activity.status === 'done' || activity.status === 'error') {
      // 任务汇报会额外写一条 "task#id ..." 活动，名册里只留任务那条，避免同一件事出现两遍
      if (!activity.text.startsWith('task#')) {
        entry.recentDone.push({ kind: 'activity', text: activity.text, at: activity.at });
      }
    }
  }

  for (const task of state.tasks) {
    const name = task.assignedTo ?? task.owner;
    const entry = entries.get(name);
    if (!entry) continue;
    const at = task.reportedAt ?? task.updatedAt;
    if (!entry.lastReportAt || at > entry.lastReportAt) entry.lastReportAt = at;
    if (task.status === 'in_progress') entry.inProgress.push(task.id);
    if (task.status === 'done' || task.status === 'blocked') {
      entry.recentDone.push({ kind: 'task', text: `#${task.id} ${task.pkg}: ${task.result ?? task.status}`, at });
    }
  }

  const nowMs = Date.now();
  const members = [...entries.values()].map((entry) => ({
    ...entry,
    recentDone: entry.recentDone.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 3),
    silentSec: entry.lastReportAt ? Math.max(0, Math.round((nowMs - Date.parse(entry.lastReportAt)) / 1000)) : null,
    // 未读数：别人发的、比他自己的已读水位新的消息
    unread: state.messages.filter((message) => message.id > Number(state.seen[entry.name] ?? 0) && message.from !== entry.name).length,
  }));

  const known = new Set(members.map((member) => member.name));
  const unregistered = [...new Set(
    [...state.activities.map((item) => item.from), ...state.tasks.map((task) => task.assignedTo ?? task.owner)]
      .filter((name) => name && !known.has(name)),
  )];

  return { members, unregistered };
}

// 归属表：一份产物只有一个 owner；下面用关键词从活动里自动发现"两个人在同一产物上开工"
function ownershipFile() {
  return join(STATE_DIR, 'ownership.json');
}

function readOwnershipRaw() {
  try {
    return JSON.parse(readFileSync(ownershipFile(), 'utf8'));
  } catch {
    return { items: [] };
  }
}

function readIgnore() {
  const raw = readOwnershipRaw();
  return Array.isArray(raw.ignore) ? raw.ignore.map(String) : [];
}

function readOwnership() {
  try {
    const data = readOwnershipRaw();
    const items = Array.isArray(data.items) ? data.items : [];
    return items
      .filter((item) => item && item.product && item.owner)
      .map((item) => ({ ...item, match: Array.isArray(item.match) ? item.match : [] }));
  } catch {
    return [];
  }
}

function writeOwnership(items) {
  const keep = readOwnershipRaw().ignore;
  const payload = {
    updatedAt: now(),
    note: '一份产物只有一个 owner；开工前先查这里。',
    ignore: Array.isArray(keep) ? keep : [],
    items,
  };
  writeFileAtomic(ownershipFile(), JSON.stringify(payload, null, 2));
  return payload.items;
}

// 待拍板清单：只读 coordination/PENDING-DECISIONS.md，按 `### P-00X` 切条目。
// 不改文件、不改决策状态；文件缺失/读不到返回空清单 + error，页面显示「暂无待拍板」。
const PENDING_SOURCE = 'coordination/PENDING-DECISIONS.md';

function cleanPendingText(value) {
  return String(value ?? '').replace(/\*\*/g, '').replace(/`/g, '').trim();
}

function escHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 服务端渲染待拍板列表：给 /api/pending?format=html 自检用，与页面同结构。 */
export function pendingListHtml(items = []) {
  if (!items.length) return '<div id="pendingList"><div class="empty">暂无待拍板</div></div>';
  return '<div id="pendingList">' + items.map((p) => '<div class="rowitem"><b>' + escHtml(p.id) + '</b> ' + escHtml(p.title || '') + (p.status ? '<div class="pd-line meta">现状：' + escHtml(p.status) + '</div>' : '') + (p.action ? '<div class="pd-action">要你定：' + escHtml(p.action) + '</div>' : '') + (p.impact ? '<div class="pd-line meta">影响：' + escHtml(p.impact) + '</div>' : '') + '<div><input data-reply-input="' + escHtml(p.id) + '" placeholder="如：A / 已阅" /> <button data-reply="' + escHtml(p.id) + '">发到老板频道</button></div></div>').join('') + '</div>';
}

/** 只读解析版本对比数据（D-068）：文件缺失/损坏回退内置 3 条，不抛错。 */
const VERSION_SOURCE = 'coordination/version-comparisons.json';
export function readVersionComparisons() {
  const file = join(STATE_DIR, 'version-comparisons.json');
  if (!existsSync(file)) return { ok: true, source: VERSION_SOURCE, fallback: true, items: BUILTIN_VERSIONS };
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    const items = Array.isArray(parsed?.items) ? parsed.items.filter((item) => item && typeof item === 'object' && (item.id || item.task)) : [];
    if (!items.length) return { ok: true, source: VERSION_SOURCE, fallback: true, error: 'E_EMPTY', items: BUILTIN_VERSIONS };
    return { ok: true, source: VERSION_SOURCE, updatedAt: parsed.updatedAt ?? '', items };
  } catch (error) {
    return { ok: true, source: VERSION_SOURCE, fallback: true, error: 'E_PARSE: ' + error.message, items: BUILTIN_VERSIONS };
  }
}

/** 服务端渲染版本对比卡片：给 /api/versions?format=html 自检用。 */
export function versionsListHtml(items = []) {
  if (!items.length) return '<div id="versionsList"><div class="empty">当前没有可对比的版本</div></div>';
  return '<div id="versionsList">' + items.map((p) => {
    const v1 = p.v1 || {};
    const v2 = p.v2 || {};
    const id = p.id ?? p.task ?? '';
    return '<div class="card" data-version="' + escHtml(id) + '"><h4>' + escHtml(id) + ' · ' + escHtml(p.title || '') + '</h4><div class="pair"><div class="card v1"><h4>' + escHtml(v1.label || '') + '</h4><div>「' + escHtml(v1.quote || '') + '」</div></div><div class="card v2"><h4>' + escHtml(v2.label || '') + '</h4><div>「' + escHtml(v2.quote || '') + '」</div></div></div></div>';
  }).join('') + '</div>';
}

/** 解析仓库事件标题里的 name@version（含 scope）。 */
function splitNameVersion(title) {
  const match = /^(.+?)@(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(String(title ?? '').trim());
  return match ? { pkg: match[1], version: match[2] } : null;
}

/** semver 降序（纯数字段比较，解析失败按字符串降序）。 */
function semverCompare(left, right) {
  const parse = (value) => String(value ?? '').split('.').map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (b[index] || 0) - (a[index] || 0);
    if (diff) return diff;
  }
  return 0;
}

/** 读 coordination/release-history.json（阿衡回填）：兼容 packages.{pkg}.versions[] / 对象按版本 / 直接 pkg 映射。 */
function readReleaseHistoryFile() {
  const file = join(STATE_DIR, 'release-history.json');
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    const packages = parsed && typeof parsed === 'object'
      ? (parsed.packages && typeof parsed.packages === 'object' ? parsed.packages : (parsed.pkgs && typeof parsed.pkgs === 'object' ? parsed.pkgs : parsed))
      : null;
    if (!packages || typeof packages !== 'object') return null;
    const out = new Map();
    for (const [pkg, value] of Object.entries(packages)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const raw = Array.isArray(value.versions) ? value.versions
        : value.versions && typeof value.versions === 'object' ? Object.entries(value.versions).map(([version, item]) => ({ version, ...(item && typeof item === 'object' ? item : { changes: String(item ?? '') }) }))
          : Object.entries(value).filter(([key]) => /^\d+\.\d+\.\d+/.test(key)).map(([version, item]) => ({ version, ...(item && typeof item === 'object' ? item : { changes: String(item ?? '') }) }));
      if (!raw.length) continue;
      out.set(pkg, raw.map((item) => ({
        version: String(item.version ?? ''),
        status: item.status ? String(item.status) : '',
        at: item.at ? String(item.at) : '',
        by: item.by ? String(item.by) : '',
        changes: item.changes ? String(item.changes).slice(0, 200) : '',
        evidence: item.evidence ? String(item.evidence) : '',
        ref: item.ref ? String(item.ref) : '',
        compareRef: item.compareRef ? String(item.compareRef) : (item.compare ? String(item.compare) : ''),
        source: 'release-history.json',
      })).filter((item) => item.version));
    }
    return out;
  } catch {
    return null;
  }
}

/** 从 PUBLISH-LEDGER 的 plugin 事件补版本（add/done；done 优先作 published）。 */
function readLedgerVersions() {
  const out = new Map();
  for (const event of readPublishLedger()) {
    if (event.kind !== 'plugin' || !['add', 'done'].includes(event.action)) continue;
    const parsed = splitNameVersion(event.title);
    if (!parsed) continue;
    if (!out.has(parsed.pkg)) out.set(parsed.pkg, new Map());
    const versions = out.get(parsed.pkg);
    const current = versions.get(parsed.version) ?? { version: parsed.version, status: '', at: '', by: '', changes: '', evidence: '', compareRef: '', source: 'PUBLISH-LEDGER' };
    if (event.action === 'done') {
      current.status = 'published';
      current.at = current.at || String(event.ts ?? '');
      current.evidence = current.evidence || String(event.evidence ?? '');
    } else if (!current.at) {
      current.at = String(event.ts ?? '');
    }
    current.by = current.by || String(event.actor ?? '');
    versions.set(parsed.version, current);
  }
  return out;
}

/** 合并三源（release-history.json > room releases > ledger），按版本降序。 */
export function readReleaseHistory(pkgFilter = '') {
  const packages = new Map();
  const ensure = (pkg) => {
    if (!packages.has(pkg)) packages.set(pkg, new Map());
    return packages.get(pkg);
  };
  for (const [pkg, versions] of readLedgerVersions()) for (const item of versions.values()) ensure(pkg).set(item.version, { ...item });
  for (const release of readState().releases ?? []) {
    if (!release?.pkg || !release?.version) continue;
    const item = ensure(String(release.pkg)).get(String(release.version)) ?? { version: String(release.version), changes: '', evidence: '', compareRef: '', source: 'room' };
    item.status = String(release.status ?? item.status ?? '');
    item.at = String(release.publishedAt ?? release.decidedAt ?? release.at ?? item.at ?? '');
    item.by = String(release.requestedBy ?? item.by ?? '');
    if (release.changes) item.changes = String(release.changes).slice(0, 200);
    ensure(String(release.pkg)).set(String(release.version), item);
  }
  const file = readReleaseHistoryFile();
  if (file) {
    for (const [pkg, versions] of file) {
      for (const item of versions) {
        const base = ensure(pkg).get(item.version) ?? {};
        const merged = { ...base, ...item };
        for (const key of ['status', 'at', 'by', 'changes', 'evidence', 'compareRef', 'ref']) {
          if (!merged[key] && base[key]) merged[key] = base[key];
        }
        ensure(pkg).set(item.version, merged);
      }
    }
  }
  const names = pkgFilter ? [pkgFilter] : [...packages.keys()];
  return names.map((pkg) => {
    const versions = [...(packages.get(pkg)?.values() ?? [])]
      .map((item) => ({ status: '', at: '', by: '', changes: '', evidence: '', compareRef: '', ...item }))
      .sort((a, b) => semverCompare(a.version, b.version));
    return { pkg, latest: versions[0]?.version ?? null, versions };
  });
}

/** 发布·版本历史页面自检：?format=html 渲染折叠组 + 版本行（无数据不白屏）。 */
export function releaseHistoryHtml(packages = []) {
  const withData = packages.filter((item) => Array.isArray(item.versions) && item.versions.length);
  if (!withData.length) return '<div id="releaseHistory"><div class="empty">暂无发布记录</div></div>';
  return '<div id="releaseHistory">' + withData.map((item) => '<div class="relgroup" data-pkg="' + escHtml(item.pkg) + '"><div class="relhead"><b>' + escHtml(item.pkg) + '</b> <span class="meta">' + escHtml(item.latest || '') + ' · ' + item.versions.length + ' 个版本</span></div>' + item.versions.map((version) => '<div class="relver" data-version="' + escHtml(version.version) + '"><b>' + escHtml(version.version) + '</b> <span class="meta">' + escHtml(version.status || '') + ' · ' + escHtml(version.at || '') + ' · ' + escHtml(version.by || '') + '</span><div>' + escHtml(version.changes || '无记录') + '</div></div>').join('') + '</div>').join('') + '</div>';
}

export function readPendingDecisions() {
  const file = join(STATE_DIR, 'PENDING-DECISIONS.md');
  if (!existsSync(file)) return { source: PENDING_SOURCE, items: [] };
  try {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    const items = [];
    let cur = null;
    let section = '';
    const hasPendingSection = lines.some((line) => /^\s*##\s+/.test(line) && /还等你|待拍板|未定|待定/.test(line));
    for (const line of lines) {
      const sectionHead = line.match(/^\s*##\s+(.+?)\s*$/);
      if (sectionHead) {
        section = sectionHead[1];
        cur = null;
        continue;
      }
      const head = line.match(/^\s*###\s+(P-\d{3})\s*(.*)$/);
      if (head) {
        // 0.9.9：有「还等你」段时只算该段；没有该段（旧格式）保持全部 ### 兼容。
        if (hasPendingSection && !/还等你|待拍板|未定|待定/.test(section)) {
          cur = null;
          continue;
        }
        cur = { id: head[1], title: cleanPendingText(head[2]), status: '', action: '', impact: '' };
        items.push(cur);
        continue;
      }
      if (!cur) continue;
      const bullet = line.match(/^\s*[-*]\s+(.+)$/);
      if (!bullet) continue;
      const body = cleanPendingText(bullet[1]);
      const kv = body.match(/^(现状|现在|这是什么|要你做|要你定|只能你点|要老板做|影响)\s*[:：]\s*(.*)$/);
      if (kv) {
        const key = kv[1];
        const value = kv[2].trim();
        if (key === '现状' || key === '现在' || key === '这是什么') {
          cur.status = cur.status ? cur.status + '；' + value : value;
        } else if (key === '影响') {
          cur.impact = cur.impact ? cur.impact + '；' + value : value;
        } else {
          cur.action = cur.action ? cur.action + '；' + value : value;
        }
      } else if (!cur.status) {
        cur.status = body;
      } else if (!cur.action) {
        cur.action = body;
      } else {
        cur.impact = cur.impact ? cur.impact + '；' + body : body;
      }
    }
    return { source: PENDING_SOURCE, items };
  } catch (error) {
    return { source: PENDING_SOURCE, items: [], error: String(error?.message ?? error) };
  }
}

function detectConflicts(state, items, ignore) {
  const since = Date.now() - 20 * 60 * 1000;
  const skip = new Set((ignore ?? []).map(String));
  const conflicts = [];
  for (const item of items) {
    const names = new Set();
    for (const activity of state.activities) {
      const at = Date.parse(activity.at);
      if (!Number.isFinite(at) || at < since) continue;
      if (skip.has(String(activity.from))) continue;
      const text = (String(activity.text ?? '') + ' ' + String(activity.pkg ?? '')).toLowerCase();
      if (item.match.some((keyword) => text.includes(String(keyword).toLowerCase()))) names.add(activity.from);
    }
    if (names.size > 1) conflicts.push({ product: item.product, owner: item.owner, names: [...names] });
  }
  return conflicts;
}

function now() {
  return new Date().toISOString();
}

function json(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, must-revalidate',
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}


// 页面脚本自检：模板里再混进坏转义时，启动日志和 /api/health 会立刻暴露，不用等有人点开才发现白页
const pageScriptOk = (() => {
  try {
    const start = PAGE.indexOf('<script>') + '<script>'.length;
    const end = PAGE.indexOf('</script>');
    new Function(PAGE.slice(start, end));
    console.log('[page] inline script parses');
    return true;
  } catch (error) {
    console.error(`[page] inline script is broken: ${error.message}`);
    return false;
  }
})();

/** 视图页数据：消息 + 文件路径存在性（只读；不写回）。 */
const VIEW_PATH_RE = /(?:coordination|video|procedures|knowledge|incoming)\/[A-Za-z0-9_.\-\/]+\.(?:md|mjs|cjs|json|jsonl|yml|yaml|png|jpg|jpeg|mp4|txt)/g;

export function buildViewsData({ limit = 500, before = 0, tier = 'guest' } = {}) {
  const state = readState();
  const workspace = resolve(STATE_DIR, '..');
  let list = filterMessagesByTier(Array.isArray(state.messages) ? state.messages.slice() : [], tier);
  list.sort((a, b) => Number(a.id) - Number(b.id));
  if (before) list = list.filter((m) => Number(m.id) < before);
  const hasMore = list.length > limit;
  const messages = list.slice(-limit).map((m) => {
    const text = String(m.text ?? '');
    const files = [...new Set(text.match(VIEW_PATH_RE) ?? [])].map((rel) => {
      const abs = resolve(workspace, rel);
      const exists = existsSync(abs);
      return { rel, abs, exists, href: exists ? pathToFileURL(abs).href : '' };
    });
    return { id: m.id, at: m.at, from: m.from, channel: normalizeChannel(m.channel), text, files };
  });
  return { messages, hasMore, nextBefore: messages.length ? messages[0].id : 0 };
}

export async function handle(req, res) {
  ensureReady();
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    // 单写锁（0.9.2）：第二个实例只读；写请求统一 503，读接口照常
    if (req.method === 'POST' && writeLock.readOnly) {
      return json(res, 503, {
        ok: false,
        error: 'E_READONLY',
        note: '另一个协作室实例正在写（pid ' + (writeLock.holder?.pid ?? '?') + '）；本实例只读，不接收写入',
        holder: writeLock.holder,
      });
    }
    if (req.method === 'GET' && url.pathname === '/favicon.ico') {
      res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
      res.end();
      return;
    }
    if (req.method === 'GET' && url.pathname === '/views') {
      // 0.5.1：视图并入首页；旧地址重定向，避免死链
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    if (req.method === 'GET' && url.pathname === '/classic') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderPage());
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/views-data') {
      const limit = Math.max(1, Math.min(1000, Number(url.searchParams.get('limit') ?? 500) || 500));
      const before = Math.max(0, Number(url.searchParams.get('before') ?? 0) || 0);
      return json(res, 200, buildViewsData({ limit, before, tier: tierOf(req) }));
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, must-revalidate',
        Pragma: 'no-cache',
      });
      res.end(renderHomePage({ token: readRoomTokens().internal || '' }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/publish-ledger') {
      // 只读：发布台账（PUBLISH-LEDGER.jsonl 优先，其次 Markdown 表）；不写回、不改状态
      return json(res, 200, { items: readPublishLedger() });
    }
    if (req.method === 'GET' && url.pathname === '/api/messages') {
      // 0.8.0：在线 + 存档统一分页（before 小于本页最早 id，用于页面滚动加载更早）
      const tier = tierOf(req);
      const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') ?? 50) || 50));
      const before = Math.max(0, Number(url.searchParams.get('before') ?? 0) || 0);
      const channel = String(url.searchParams.get('channel') ?? 'all');
      const live = filterMessagesByTier(readState().messages, tier).map((m) => ({ ...m, source: 'live' }));
      const archive = filterMessagesByTier(readArchiveMessages(), tier).map((m) => ({ ...m, source: 'archive' }));
      const byId = new Map();
      for (const message of [...archive, ...live]) byId.set(Number(message.id), message); // live wins on duplicate
      let list = [...byId.values()].sort((a, b) => Number(a.id) - Number(b.id));
      if (channel !== 'all') list = list.filter((m) => normalizeChannel(m.channel) === channel);
      if (before) list = list.filter((m) => Number(m.id) < before);
      const hasMore = list.length > limit;
      const page = list.slice(-limit);
      return json(res, 200, {
        messages: page.map((m) => ({ id: m.id, from: m.from, at: m.at, channel: normalizeChannel(m.channel), text: m.text, mentions: m.mentions || [], source: m.source })),
        hasMore,
        nextBefore: page.length ? page[0].id : 0,
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/search') {
      // 0.8.0：先搜在线窗口，再扫按月存档；命中带 source=live|archive
      const q = String(url.searchParams.get('q') ?? '').trim().toLowerCase();
      if (!q) return json(res, 400, { error: 'q required' });
      const tier = tierOf(req);
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') ?? 20) || 20));
      const channel = String(url.searchParams.get('channel') ?? 'all');
      const live = filterMessagesByTier(readState().messages, tier).map((m) => ({ ...m, source: 'live' }));
      const archive = filterMessagesByTier(readArchiveMessages(), tier).map((m) => ({ ...m, source: 'archive' }));
      const byId = new Map();
      for (const message of [...live, ...archive]) byId.set(Number(message.id), message); // live wins
      const items = [...byId.values()]
        .filter((m) => channel === 'all' || normalizeChannel(m.channel) === channel)
        .filter((m) => (String(m.text ?? '') + ' ' + String(m.from ?? '')).toLowerCase().includes(q))
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, limit)
        .map((m) => ({ id: m.id, from: m.from, at: m.at, channel: normalizeChannel(m.channel), text: m.text, source: m.source }));
      return json(res, 200, { q, items, count: items.length });
    }
    if (req.method === 'GET' && url.pathname === '/api/versions') {
      // D-068 版本对比数据：只读 coordination/version-comparisons.json；缺失/损坏回退内置 3 条
      const versions = readVersionComparisons();
      if (url.searchParams.get('format') === 'html') {
        res.statusCode = 200;
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(versionsListHtml(versions.items));
        return;
      }
      return json(res, 200, {
        ok: true,
        source: versions.source,
        updatedAt: versions.updatedAt ?? '',
        fallback: Boolean(versions.fallback),
        count: versions.items.length,
        items: versions.items,
        ...(versions.error ? { error: versions.error } : {}),
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/release-history') {
      // D-068+ 发布·版本历史（只读，internal+）：?pkg= 单个包，省略返回全部包
      if (tierOf(req) === 'guest') return json(res, 403, { error: 'E_FORBIDDEN', note: 'release-history requires internal token' });
      const pkg = String(url.searchParams.get('pkg') ?? '').trim();
      const packages = readReleaseHistory(pkg);
      if (url.searchParams.get('format') === 'html') {
        res.statusCode = 200;
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(releaseHistoryHtml(packages));
        return;
      }
      if (pkg) {
        const item = packages[0] ?? { pkg, latest: null, versions: [] };
        return json(res, 200, { ok: true, pkg: item.pkg, latest: item.latest, versions: item.versions });
      }
      return json(res, 200, { ok: true, packages });
    }
    if (req.method === 'GET' && url.pathname === '/api/schedules') {
      // 0.10.0：定时任务只读双源（DSH 实时 + WorkBuddy 快照）；prompt/description 仅 internal/admin 可见
      if (tierOf(req) === 'guest') return json(res, 403, { error: 'E_FORBIDDEN', note: 'schedules require internal token' });
      const state = readState();
      const roster = rosterOf(state);
      const names = [...new Set([
        ...(state.members || []).map((member) => member.name),
        ...((roster.members || []).map((member) => member.name)),
      ].filter(Boolean))];
      return json(res, 200, buildSchedulesData({ stateDir: STATE_DIR, memberNames: names }));
    }
    if (req.method === 'GET' && url.pathname === '/api/pending') {
      // 待拍板：页面打开时现取现渲染，不依赖 /api/state 的 META 缓存；?format=html 供 curl 自检
      if (tierOf(req) === 'guest') return json(res, 403, { error: 'E_FORBIDDEN', note: 'pending requires internal token' });
      const pending = readPendingDecisions();
      if (url.searchParams.get('format') === 'html' || url.searchParams.get('debug') === '1') {
        res.statusCode = 200;
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(pendingListHtml(pending.items));
        return;
      }
      return json(res, 200, { ok: true, ...pending });
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const state = readState();
      const tier = tierOf(req);
      const visibleMessages = filterMessagesByTier(state.messages, tier);
      const activitySince = Number(url.searchParams.get('activitySince') ?? 0);
      // 历史分页/搜索：?since/until(ISO 或 since=数字id) & q & limit & before
      // 不传任何消息参数时保持旧行为（messages 全量、返回字段不变）
      const sinceRaw = url.searchParams.get('since');
      const untilRaw = url.searchParams.get('until');
      const q = String(url.searchParams.get('q') ?? '').trim().toLowerCase();
      const limit = Math.max(0, Math.min(500, Number(url.searchParams.get('limit') ?? 0) || 0));
      const before = Math.max(0, Number(url.searchParams.get('before') ?? 0) || 0);
      const windowed = Boolean(sinceRaw || untilRaw || q || before || limit);
      let messages = visibleMessages;
      let hasMore = false;
      let nextBefore = null;
      if (windowed) {
        const sinceIsId = Boolean(sinceRaw) && /^\d+$/.test(String(sinceRaw));
        const sinceId = sinceIsId ? Number(sinceRaw) : 0;
        const sinceAt = sinceRaw && !sinceIsId ? Date.parse(String(sinceRaw)) : NaN;
        const untilAt = untilRaw ? Date.parse(String(untilRaw)) : NaN;
        messages = visibleMessages.filter((m) => {
          if (sinceId && !(Number(m.id) > sinceId)) return false;
          if (Number.isFinite(sinceAt) && !(Date.parse(m.at) >= sinceAt)) return false;
          if (Number.isFinite(untilAt) && !(Date.parse(m.at) < untilAt)) return false;
          if (before && !(Number(m.id) < before)) return false;
          if (q) {
            const hay = (String(m.text ?? '') + ' ' + String(m.from ?? '')).toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }).sort((a, b) => Number(a.id) - Number(b.id));
        if (limit > 0 && messages.length > limit) {
          messages = messages.slice(-limit);
          hasMore = true;
        }
        if (messages.length) {
          nextBefore = messages[0].id;
          // 窗口内没有更多，但房间整体还有更早的消息 → 仍可「加载更早」
          if (!hasMore) hasMore = visibleMessages.some((m) => Number(m.id) < Number(nextBefore));
          else hasMore = true;
        }
      }
      const ownership = readOwnership();
      json(res, 200, {
        ...state,
        readOnly: writeLock.readOnly,
        lockHolder: writeLock.holder,
        messages,
        // 0.4.0：旧记录没有 kind 的一律按 plugin（向后兼容）
        releases: (state.releases ?? []).map((release) => ({ kind: 'plugin', ...release })),
        activities: activitySince > 0 ? state.activities.filter((a) => a.id > activitySince) : state.activities,
        roster: rosterOf(state),
      // 验收口径 §7④：状态计数必须是算出来的，不能另存一份（否则迟早与实际不一致）
      taskCounts: (state.tasks || []).reduce((acc, t) => {
        const k = String(t.status ?? 'unknown');
        acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {}),
        ownership,
        pending: readPendingDecisions(),
        conflicts: detectConflicts(state, ownership, readIgnore()),
        ...(windowed ? { hasMore, nextBefore } : {}),
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/ownership') {
      json(res, 200, { items: readOwnership() });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/ownership') {
      const body = await readBody(req);
      const items = readOwnership();
      const product = String(body.product ?? '').trim();
      if (body.action === 'remove') {
        const next = items.filter((item) => item.product !== product);
        writeOwnership(next);
        return json(res, 200, { ok: true, removed: items.length - next.length });
      }
      const owner = String(body.owner ?? '').trim();
      if (!product || !owner) return json(res, 400, { error: 'product and owner required' });
      const match = Array.isArray(body.match)
        ? body.match.map(String)
        : (body.match ? String(body.match).split(/[,，\s]+/).filter(Boolean) : [product]);
      const existing = items.find((item) => item.product === product);
      if (existing) {
        existing.owner = owner;
        existing.match = match;
        if (body.note !== undefined) existing.note = String(body.note);
      } else {
        items.push({ product, owner, match, note: body.note ? String(body.note) : '' });
      }
      const saved = writeOwnership(items);
      return json(res, 200, { ok: true, items: saved });
    }
    if (req.method === 'GET' && url.pathname === '/api/roster') {
      const roster = rosterOf(readState());
      // guest 只看得到成员存在与角色，看不到别人的实时状态
      if (tierOf(req) === 'guest') {
        return json(res, 200, {
          ...roster,
          members: (roster.members || []).map(({ current, lastReportAt, silentSec, unread, inProgress, recentDone, ...rest }) => rest),
        });
      }
      json(res, 200, roster);
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/member') {
      const body = await readBody(req);
      const name = String(body.name ?? '').trim();
      if (!name) return json(res, 400, { error: 'name required' });
      const state = readState();
      if (body.action === 'rename') {
        const nextName = String(body.newName ?? '').trim();
        if (!nextName) return json(res, 400, { error: 'newName required' });
        const target = state.members.find((item) => item.name === name);
        if (!target) return json(res, 404, { error: 'member not found' });
        if (state.members.some((item) => item.name === nextName)) return json(res, 409, { error: 'name already taken' });
        target.name = nextName;
        target.updatedAt = now();
        // 改名要把历史记录一起搬过去，否则名册里会留下一个"没登记却发过言"的旧名字
        for (const activity of state.activities) if (activity.from === name) activity.from = nextName;
        for (const task of state.tasks) {
          if (task.assignedTo === name) task.assignedTo = nextName;
          if (task.owner === name) task.owner = nextName;
        }
        for (const message of state.messages) if (message.from === name) message.from = nextName;
        const saved = writeState(state);
        return json(res, 200, { ok: true, renamed: target, roster: rosterOf(saved) });
      }
      if (body.action === 'remove') {
        const before = state.members.length;
        state.members = state.members.filter((member) => member.name !== name);
        writeState(state);
        return json(res, 200, { ok: true, removed: before - state.members.length });
      }
      let member = state.members.find((item) => item.name === name);
      if (!member) {
        member = { name, role: null, note: null, joinedAt: now() };
        state.members.push(member);
      }
      if (body.role !== undefined) member.role = body.role ? String(body.role) : null;
      if (body.note !== undefined) member.note = body.note ? String(body.note) : null;
      // sessionId 由 coordination-bridge 插件写入，用来把房间成员和 DSH 会话对上号（唤醒要用）
      // 唯一性（#695）：一个 sessionId 只能绑一名成员；换绑同名的自己是允许的，抢别人的是 409。
      // 不校验会让 @ 落到错误会话（#686 听澜被绑到 lead 的会话）。
      if (body.sessionId !== undefined) {
        const nextSessionId = body.sessionId ? String(body.sessionId) : null;
        if (nextSessionId) {
          const conflict = state.members.find(
            (item) => item.name !== name && item.sessionId && String(item.sessionId) === nextSessionId,
          );
          if (conflict) {
            const existingNames = state.members
              .filter((item) => item.sessionId && String(item.sessionId) === nextSessionId)
              .map((item) => item.name);
            return json(res, 409, {
              error: 'sessionId already bound',
              sessionId: nextSessionId,
              existing: conflict.name,
              existingNames,
            });
          }
        }
        member.sessionId = nextSessionId;
      }
      member.updatedAt = now();
      const saved = writeState(state);
      return json(res, 200, { ok: true, member, total: saved.members.length });
    }
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const state = readState();
      json(res, 200, {
        ok: true,
        pageOk: pageScriptOk,
        pid: process.pid,
        readOnly: writeLock.readOnly,
        lockHolder: writeLock.holder,
        uptimeSec: Math.round(process.uptime()),
        startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        stateFile: STATE_FILE,
        counts: {
          messages: state.messages.length,
          tasks: state.tasks.length,
          releases: state.releases.length,
          activities: state.activities.length,
        },
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/message') {
      const body = await readBody(req);
      const text = String(body.text ?? '').trim();
      if (!text) return json(res, 400, { error: 'text required' });
      const state = readState();
      const id = state.nextId++;
      const from = String(body.from ?? 'human');
      const knownMembers = new Set(state.members.map((member) => member.name));
      const mentions = parseMentions(text, [...knownMembers]).filter((name) => name === '全体成员' || knownMembers.has(name));
      const channel = normalizeChannel(body.channel);
      if (!channelsForTier(tierOf(req), 'send').includes(channel)) {
        return json(res, 403, { error: 'E_CHANNEL_FORBIDDEN', channel });
      }
      state.messages.push({ id, from, text, mentions, channel, at: now() });
      state.seen[from] = id; // 发言即已读到这条，自己的消息不算未读
      trimStateMessages(state);
      writeState(state);
      return json(res, 200, { ok: true, id, mentions, channel });
    }
    if (req.method === 'GET' && url.pathname === '/api/inbox') {
      const name = String(url.searchParams.get('name') ?? '').trim();
      if (!name) return json(res, 400, { error: 'name required' });
      const state = readState();
      const cursor = Number(state.seen[name] ?? 0);
      // 0.6.3：按档位过滤可读通道；boss 简报仍不进普通团队 inbox（老板查自己收件箱除外）。
      const readable = filterMessagesByTier(state.messages, tierOf(req));
      const unread = readable.filter((message) =>
        message.id > cursor && (name === 'human' || message.channel !== 'boss'));
      const messages = unread.map((message) => ({
        ...message,
        forMe: (message.mentions ?? []).includes(name) || (message.mentions ?? []).includes('全体成员'),
      }));
      // 0.8.0：context = 最近摘要（≤300 字）+ 与我相关的 @（最多 5 条）+ 未读数
      const summaries = Array.isArray(state.summaries) ? state.summaries : [];
      const fallbackSummary = readable.length ? summarizeBatch(readable.slice(-50)) : '';
      const summary = String(summaries.length ? summaries[summaries.length - 1] : fallbackSummary || '').slice(0, 300);
      const mentionItems = messages
        .filter((message) => (message.mentions ?? []).includes(name) || (message.mentions ?? []).includes('全体成员'))
        .slice(-5)
        .map((message) => ({ id: message.id, from: message.from, at: message.at, channel: normalizeChannel(message.channel), text: String(message.text ?? '').slice(0, 200), mentions: message.mentions || [] }));
      return json(res, 200, {
        name,
        cursor,
        unreadCount: messages.length,
        needReply: messages.filter((message) => message.forMe).length,
        messages,
        context: { summary, mentions: mentionItems, unread: messages.length },
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/seen') {
      const body = await readBody(req);
      const name = String(body.name ?? '').trim();
      if (!name) return json(res, 400, { error: 'name required' });
      const state = readState();
      const latest = state.messages.reduce((max, message) => Math.max(max, message.id), 0);
      const throughId = Number(body.throughId) || latest;
      state.seen[name] = Math.max(Number(state.seen[name] ?? 0), throughId);
      writeState(state);
      return json(res, 200, { ok: true, name, seen: state.seen[name], unread: state.messages.filter((m) => m.id > state.seen[name] && m.from !== name).length });
    }
    if (req.method === 'GET' && url.pathname === '/api/tasks') {
      const state = readState();
      const owner = url.searchParams.get('owner');
      const tasks = owner
        ? state.tasks.filter((task) => task.assignedTo === owner || task.owner === owner)
        : state.tasks;
      return json(res, 200, { tasks });
    }
    if (req.method === 'POST' && url.pathname === '/api/report') {
      const body = await readBody(req);
      const state = readState();
      const task = state.tasks.find((item) => item.id === Number(body.taskId));
      if (!task) return json(res, 404, { error: 'task not found' });
      const from = String(body.from ?? 'unknown');
      // 0.9.8：新状态机。旧调用缺省 status 保持 0.2.5 行为（done → delivered）；
      // 旧 accepted/returned 继续可用（映射 verified/reopened），避免老客户端断。
      const requested = body.status === undefined || body.status === null || body.status === ''
        ? 'done' : String(body.status);
      const legacyMap = { started: 'in_progress', done: 'delivered', accepted: 'verified', returned: 'reopened', rejected: 'reopened' };
      const status = legacyMap[requested] ?? requested;
      const allowedStatuses = new Set(['open', 'in_progress', 'delivered', 'verified', 'reopened', 'blocked', 'done']);
      if (!allowedStatuses.has(status)) return json(res, 400, { error: 'invalid status', status: requested });
      const text = String(body.text ?? '').trim();
      if (status === 'verified' || status === 'reopened') {
        const admins = new Set(['human', '阿衡']);
        const permitted = admins.has(from) || (task.reviewer && task.reviewer === from);
        if (!permitted) {
          return json(res, 403, { error: status === 'verified' ? '验收需要验收人或管理员权限' : '退回需要验收人或管理员权限', from, reviewer: task.reviewer ?? null });
        }
        const reopens = Number(task.reopenCount ?? task.returnCount) || 0;
        if (status === 'reopened' && reopens >= 2 && from !== 'human') {
          return json(res, 403, { error: '已退回两次，第三次由 human 处理', from, reopenCount: reopens });
        }
      }
      if (status === 'open') {
        task.status = 'open';
        task.assignedTo = body.assignedTo ? String(body.assignedTo) : task.assignedTo;
      } else if (status === 'in_progress') {
        task.status = 'in_progress';
        task.assignedTo = from;
      } else if (status === 'delivered') {
        task.status = 'delivered';
        task.assignedTo = from;
        task.result = text;
        task.reportedAt = now();
        task.verify = 'pending';
      } else if (status === 'verified') {
        task.status = requested === 'accepted' ? 'accepted' : 'verified';
        task.reviewer = String(body.reviewer ?? from);
        task.acceptedAt = now();
        task.verifiedAt = now();
        task.verify = 'passed';
        if (text) task.result = text;
      } else if (status === 'reopened') {
        task.status = requested === 'returned' ? 'returned' : 'reopened';
        task.returnReason = text || '（未写理由）';
        task.reopenCount = (Number(task.reopenCount ?? task.returnCount) || 0) + 1;
        task.returnCount = task.reopenCount; // 旧字段兼容
        task.reviewer = String(body.reviewer ?? from);
        task.returnedAt = now();
        task.reopenedAt = now();
        task.verify = 'rejected';
      } else if (status === 'blocked') {
        task.status = 'blocked';
        task.assignedTo = from;
        task.result = text;
        task.reportedAt = now();
      } else {
        task.status = 'done';
        task.assignedTo = from;
        task.result = text;
        task.reportedAt = now();
      }
      task.updatedAt = now();
      const activityId = state.nextId++;
      state.activities.push({
        id: activityId,
        from,
        status: status === 'in_progress' ? 'working'
          : status === 'delivered' ? 'delivered'
          : status === 'verified' ? 'done'
          : status === 'reopened' ? 'returned'
          : status === 'blocked' ? 'blocked'
          : status === 'done' ? 'done'
          : 'working',
        text: `task#${task.id} ${task.pkg}: ${text || status}`,
        pkg: task.pkg,
        at: now(),
      });
      writeState(state);
      return json(res, 200, { ok: true, task });
    }
    if (req.method === 'POST' && url.pathname === '/api/activity') {
      const body = await readBody(req);
      const text = String(body.text ?? '').trim();
      if (!text) return json(res, 400, { error: 'text required' });
      const state = readState();
      const id = state.nextId++;
      state.activities.push({
        id,
        from: String(body.from ?? 'unknown'),
        status: String(body.status ?? 'working'),
        text,
        pkg: body.pkg ? String(body.pkg) : null,
        at: now(),
      });
      // keep the activity log bounded
      if (state.activities.length > 500) state.activities = state.activities.slice(-500);
      writeState(state);
      return json(res, 200, { ok: true, id });
    }
    if (req.method === 'POST' && url.pathname === '/api/task') {
      const body = await readBody(req);
      const state = readState();
      if (body.action === 'add') {
        if (!body.pkg) return json(res, 400, { error: 'pkg required' });
        const id = state.nextId++;
        state.tasks.push({
          id,
          pkg: String(body.pkg),
          version: body.version ? String(body.version) : null,
          owner: body.owner ? String(body.owner) : null,
          assignedTo: body.assignedTo ? String(body.assignedTo) : (body.owner ? String(body.owner) : null),
          goal: body.goal ? String(body.goal) : '',
          status: 'open',
          due: body.due ? String(body.due) : null,
          verify: 'pending',
          reopenCount: 0,
          parentId: body.parentId === undefined || body.parentId === null || body.parentId === '' ? null : Number(body.parentId),
          updatedAt: now(),
        });
        writeState(state);
        return json(res, 200, { ok: true, id });
      }
      if (body.action === 'update') {
        const task = state.tasks.find((item) => item.id === Number(body.id));
        if (!task) return json(res, 404, { error: 'task not found' });
        if (body.status) task.status = String(body.status);
        if (body.owner !== undefined) task.owner = body.owner ? String(body.owner) : null;
        if (body.assignedTo !== undefined) task.assignedTo = body.assignedTo ? String(body.assignedTo) : null;
        if (body.version !== undefined) task.version = body.version ? String(body.version) : null;
        if (body.goal !== undefined) task.goal = String(body.goal);
        if (body.due !== undefined) task.due = body.due ? String(body.due) : null;
        if (body.verify !== undefined) task.verify = String(body.verify);
        if (body.reopenCount !== undefined) task.reopenCount = Number(body.reopenCount) || 0;
        if (body.parentId !== undefined) task.parentId = body.parentId === null || body.parentId === '' ? null : Number(body.parentId);
        task.updatedAt = now();
        writeState(state);
        return json(res, 200, { ok: true, task });
      }
      return json(res, 400, { error: 'unknown action' });
    }
    if (req.method === 'POST' && url.pathname === '/api/release') {
      const body = await readBody(req);
      const state = readState();
      if (body.action === 'request') {
        if (!body.pkg || !body.version) return json(res, 400, { error: 'pkg and version required' });
        state.releases.push({
          id: state.nextId++,
          pkg: String(body.pkg),
          version: String(body.version),
          kind: RELEASE_KINDS.has(String(body.kind ?? 'plugin')) ? String(body.kind ?? 'plugin') : 'plugin',
          requestedBy: String(body.requestedBy ?? 'human'),
          changes: body.changes ? String(body.changes).slice(0, 200) : '',
          status: 'pending',
          at: now(),
        });
        writeState(state);
        return json(res, 200, { ok: true });
      }
      if (body.action === 'approve' || body.action === 'reject') {
        const release = state.releases.find((item) => item.id === Number(body.id));
        if (!release) return json(res, 404, { error: 'release not found' });
        release.status = body.action === 'approve' ? 'approved' : 'rejected';
        release.decidedAt = now();
        writeState(state);
        return json(res, 200, { ok: true });
      }
      if (body.action === 'published') {
        const release = state.releases.find((item) => item.id === Number(body.id));
        if (!release) return json(res, 404, { error: 'release not found' });
        release.status = 'published';
        release.publishedAt = now();
        writeState(state);
        return json(res, 200, { ok: true });
      }
      return json(res, 400, { error: 'unknown action' });
    }
    json(res, 404, { error: 'not found' });
  } catch (error) {
    json(res, 500, { error: String(error) });
  }
}


/** 插件注入配置：端口用于拼绝对 URL（只影响 URL 解析），dir 指到协作室目录 */
export function configure(options = {}) {
  if (options.host) HOST = options.host;
  if (options.port) PORT = options.port;
  if (options.dir) {
    STATE_DIR = options.dir;
    STATE_FILE = join(STATE_DIR, 'state.json');
    STATE_BAK = join(STATE_DIR, 'state.bak.json');
    mkdirSync(STATE_DIR, { recursive: true });
    acquireStateLock(STATE_DIR);
  }
  stateReady = false;
  return { host: HOST, port: PORT, dir: STATE_DIR, stateFile: STATE_FILE };
}

export function pageInfo() {
  return { ok: pageScriptOk, bytes: renderPage().length };
}