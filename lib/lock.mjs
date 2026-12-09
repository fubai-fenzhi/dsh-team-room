/**
 * 协作室单写锁（0.9.2）：一个状态目录只允许一个写进程。
 *
 * - 原子创建 room.lock（open 'wx'），内容 { pid, host, at, token }；
 * - 同进程重复 acquire = 自己，保持写；
 * - 锁被别的活进程持有 → readOnly，调用方拒绝写、读照常；
 * - 持锁进程崩溃/退出后，新进程用 pid 探活判断陈旧锁并回收（不留死锁）。
 */
import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

export const LOCK_FILE = 'room.lock';

export function lockPath(dir) {
  return join(dir, LOCK_FILE);
}

export function readLock(dir) {
  try {
    const parsed = JSON.parse(readFileSync(lockPath(dir), 'utf8'));
    return parsed && Number.isInteger(parsed.pid) ? parsed : null;
  } catch {
    return null;
  }
}

/** pid 探活：自己算活；EPERM 表示存在但无权信号，也算活。 */
export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

/**
 * 抢占写锁。返回 { ok, mode:'writer'|'readonly', lock?, holder? }。
 * `pid` / `isAlive` / `now` 可注入，便于单测与模拟第二实例。
 */
export function acquireLock(dir, { pid = process.pid, host = hostname(), now = Date.now(), isAlive = isPidAlive } = {}) {
  const file = lockPath(dir);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const payload = { pid, host, at: new Date(now).toISOString(), token: Math.random().toString(36).slice(2) };
    try {
      const fd = openSync(file, 'wx');
      try { writeSync(fd, JSON.stringify(payload)); } finally { closeSync(fd); }
      return { ok: true, mode: 'writer', file, lock: payload };
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      const holder = readLock(dir);
      if (holder && holder.pid === pid) return { ok: true, mode: 'writer', file, lock: holder, owned: true };
      const stale = !holder || !isAlive(holder.pid);
      if (!stale) return { ok: false, mode: 'readonly', file, holder };
      try { unlinkSync(file); } catch { /* raced with another reclaimer */ }
    }
  }
  return { ok: false, mode: 'readonly', file, holder: readLock(dir) };
}

/** 释放自己持有的锁；别人的锁不动。 */
export function releaseLock(dir, { pid = process.pid } = {}) {
  const holder = readLock(dir);
  if (!holder || holder.pid !== pid) return false;
  try {
    unlinkSync(lockPath(dir));
    return true;
  } catch {
    return false;
  }
}

export function hasLockFile(dir) {
  return existsSync(lockPath(dir));
}
