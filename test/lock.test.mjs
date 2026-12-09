/**
 * lock.test.mjs — 0.9.2 单写锁 + 原子写
 *
 * 覆盖：单实例获得写锁 / 第二实例只读 / 同进程重入 / 释放 / 陈旧锁回收（崩溃不留死锁）/ 原子写不留 tmp。
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { acquireLock, isPidAlive, lockPath, readLock, releaseLock } from '../lib/lock.mjs';
import { writeFileAtomic } from '../lib/legacy-room.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

// ① 单实例获得写锁
const dir = mkdtempSync(join(tmpdir(), 'team-room-lock-'));
const first = acquireLock(dir, { pid: 11111, isAlive: () => true });
check('第一实例拿到写锁', first.ok === true && first.mode === 'writer' && readLock(dir).pid === 11111);

// ② 第二实例：只读，holder 指向第一实例
const second = acquireLock(dir, { pid: 22222, isAlive: () => true });
check('第二实例只读', second.ok === false && second.mode === 'readonly' && second.holder.pid === 11111);
check('第二实例不覆盖锁文件', readLock(dir).pid === 11111);

// ③ 同进程重入 = 自己，保持写
const same = acquireLock(dir, { pid: 11111, isAlive: () => true });
check('同进程重入仍是 writer', same.ok === true && same.owned === true);

// ④ 释放：别人不能放，自己能放
check('别人不能释放', releaseLock(dir, { pid: 22222 }) === false && readLock(dir).pid === 11111);
check('自己释放成功', releaseLock(dir, { pid: 11111 }) === true && readLock(dir) === null);

// ⑤ 陈旧锁回收（崩溃：pid 已死）
writeFileSync(lockPath(dir), JSON.stringify({ pid: 99999, host: 'x', at: new Date().toISOString() }), 'utf8');
const reclaimed = acquireLock(dir, { pid: 33333, isAlive: () => false });
check('崩溃后的死锁可回收', reclaimed.ok === true && readLock(dir).pid === 33333);
releaseLock(dir, { pid: 33333 });

// ⑥ 坏锁文件按陈旧处理
writeFileSync(lockPath(dir), 'not json', 'utf8');
const broken = acquireLock(dir, { pid: 44444, isAlive: () => true });
check('坏锁文件可回收', broken.ok === true && readLock(dir).pid === 44444);
releaseLock(dir, { pid: 44444 });

// ⑦ pid 探活：自己活、非法 pid 死
check('isPidAlive 自己=true / 0=false', isPidAlive(process.pid) === true && isPidAlive(0) === false);

// ⑧ 原子写：内容完整、无 .tmp 残留
const target = join(dir, 'state.json');
writeFileAtomic(target, JSON.stringify({ messages: [{ id: 1 }] }, null, 2));
const written = JSON.parse(readFileSync(target, 'utf8'));
const leftovers = readdirSync(dir).filter((name) => name.includes('.tmp'));
check('原子写内容完整', written.messages[0].id === 1);
check('原子写无 .tmp 残留', leftovers.length === 0, 'leftovers=' + JSON.stringify(leftovers));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
