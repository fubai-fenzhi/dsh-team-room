/**
 * 定时任务只读数据源（team-room 0.10.0）：
 *   - DSH 自动化任务：读 $DSH_HOME/storages/schedule.json（或 DSH_SCHEDULE_FILE），实时
 *   - WorkBuddy 快照：读 <工作区>/incoming/workbuddy/out/wb-schedules.json，只读快照
 * 不写、不建、不停任何任务；不引入第三方依赖。
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const STATUSES = new Set(['active', 'paused', 'ended']);

function normalizeStatus(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value === 'active' || value === '进行中' || value === 'running' || value === 'enabled') return 'active';
  if (value === 'paused' || value === '已暂停' || value === 'disabled') return 'paused';
  if (value === 'ended' || value === '已结束' || value === 'finished' || value === 'completed') return 'ended';
  return STATUSES.has(value) ? value : 'active';
}

function countsOf(items) {
  const counts = { total: items.length, active: 0, paused: 0, ended: 0 };
  for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
  return counts;
}

/** Default DSH schedule storage path; DSH_HOME or ~/.dsh. */
export function dshScheduleFile() {
  if (process.env.DSH_SCHEDULE_FILE) return process.env.DSH_SCHEDULE_FILE;
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  return join(home, 'storages', 'schedule.json');
}

/** WB snapshot path derived from the coordination state dir (workspace/coordination). */
export function wbScheduleFile(stateDir) {
  if (process.env.DSH_TEAM_ROOM_WB_SCHEDULES) return process.env.DSH_TEAM_ROOM_WB_SCHEDULES;
  if (!stateDir) return '';
  return join(dirname(stateDir), 'incoming', 'workbuddy', 'out', 'wb-schedules.json');
}

function ownerFromTitle(title, memberNames = []) {
  const text = String(title ?? '').trim().replace(/^定时\s+/, '');
  const names = [...new Set(memberNames.filter(Boolean).map(String))].sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (text === name) return name;
    if (text.startsWith(name) && /^(?:[\s·:：\-—(（]|接任)/.test(text.slice(name.length))) return name;
  }
  const head = text.match(/^([^\s·:：]{1,6})/);
  if (head && !/[0-9]/.test(head[1]) && /^[\u4e00-\u9fffA-Za-z]+$/.test(head[1])) return head[1];
  return '';
}

function safePrompt(value) {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

/** Read DSH schedules (read-only). Returns { source, available, error?, counts, items }. */
export function readDshSchedules({ file = dshScheduleFile(), memberNames = [] } = {}) {
  const result = { source: 'DSH', available: false, error: null, counts: { total: 0, active: 0, paused: 0, ended: 0 }, items: [] };
  if (!file || !existsSync(file)) { result.error = 'not_found'; return result; }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    result.error = 'invalid';
    result.detail = String(error.message).slice(0, 200);
    return result;
  }
  const tasks = raw?.tables?.tasks;
  if (!tasks || typeof tasks !== 'object') {
    result.error = 'invalid';
    result.detail = 'tables.tasks 缺失';
    return result;
  }
  const items = [];
  for (const [key, task] of Object.entries(tasks)) {
    if (!task || typeof task !== 'object') continue;
    const record = task.record && typeof task.record === 'object' ? task.record : {};
    const status = normalizeStatus(task.status ?? (task.enabled === false ? 'paused' : 'active'));
    const title = safePrompt(record.title) || '(无标题)';
    const last = task.lastDelivery && (task.lastDelivery.deliveredAt || task.lastDelivery.scheduledAt);
    items.push({
      key: 'dsh:' + (record.id || key),
      source: 'DSH',
      id: String(record.id || key),
      title,
      owner: ownerFromTitle(title, memberNames),
      schedule: safePrompt(record.rrule),
      rrule: safePrompt(record.rrule),
      next: record.scheduledAt || null,
      last: last || null,
      status,
      prompt: safePrompt(record.prompt),
      description: '',
    });
  }
  const rank = { active: 0, paused: 1, ended: 2 };
  items.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || String(a.next || '').localeCompare(String(b.next || '')) || String(a.title).localeCompare(String(b.title)));
  result.available = true;
  result.items = items;
  result.counts = countsOf(items);
  return result;
}

/** Read WorkBuddy snapshot (read-only). Returns { source, available, capturedAt, version, counts, items }. */
export function readWbSchedules({ file = '' } = {}) {
  const result = { source: 'WB', available: false, error: null, capturedAt: null, version: null, counts: { total: 0, active: 0, paused: 0, ended: 0 }, items: [] };
  if (!file || !existsSync(file)) { result.error = 'not_found'; return result; }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    result.error = 'invalid';
    result.detail = String(error.message).slice(0, 200);
    return result;
  }
  const tasks = Array.isArray(raw?.tasks) ? raw.tasks : Array.isArray(raw) ? raw : null;
  if (!tasks) {
    result.error = 'invalid';
    result.detail = 'tasks 缺失';
    return result;
  }
  const items = tasks.map((task, index) => {
    const title = safePrompt(task?.title) || '(无标题)';
    return {
      key: 'wb:' + (task?.id || index + 1),
      source: 'WB',
      id: String(task?.id || index + 1),
      title,
      owner: safePrompt(task?.owner),
      schedule: safePrompt(task?.schedule),
      rrule: '',
      next: task?.next ?? null,
      last: task?.last ?? null,
      status: normalizeStatus(task?.status),
      prompt: '',
      description: safePrompt(task?.description),
    };
  });
  result.available = true;
  result.capturedAt = raw?.capturedAt || null;
  result.version = raw?.version || null;
  result.items = items;
  result.counts = countsOf(items);
  return result;
}

/** Combined read-only payload for /api/schedules. */
export function buildSchedulesData({ stateDir = '', dshFile = '', wbFile = '', memberNames = [], now = new Date() } = {}) {
  const dsh = readDshSchedules({ file: dshFile || dshScheduleFile(), memberNames });
  const wb = readWbSchedules({ file: wbFile || wbScheduleFile(stateDir) });
  return {
    ok: true,
    generatedAt: now.toISOString(),
    dsh,
    wb,
  };
}
