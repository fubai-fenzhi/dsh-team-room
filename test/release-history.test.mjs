/**
 * release-history.test.mjs — 发布·版本历史 v1（GET /api/release-history + POST /api/release changes）
 *
 * 覆盖契约：有 changes / 无 changes / 包无数据；另测 ledger 兜底与 release-history.json 合并。
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { configure, readReleaseHistory, releaseHistoryHtml } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';
import { renderHomePage } from '../lib/home.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
const BASE = 'http://127.0.0.1:19397';
const get = (path, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { headers }));
const post = (path, body) => handleFetch(new Request(BASE + '/team-room' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const internal = { 'x-room-token': tokens.internal };

function makeRoom(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'team-room-release-'));
  writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
  writeFileSync(join(dir, 'state.json'), JSON.stringify({ messages: [], tasks: [], releases: [], activities: [], members: [], seen: {}, nextId: 1 }), 'utf8');
  for (const [name, body] of Object.entries(extra)) writeFileSync(join(dir, name), body, 'utf8');
  return dir;
}

// ① 有 changes：room 发布请求写入 changes，history 能读回
configure({ dir: makeRoom() });
await post('/api/release', { action: 'request', pkg: 'pkg-a', version: '1.0.1', changes: '新增版本历史 API', requestedBy: '听澜' });
const withChanges = await (await get('/api/release-history?pkg=pkg-a', internal)).json();
check('有 changes：API 返回 1 条', withChanges.ok === true && withChanges.versions.length === 1, 'latest=' + withChanges.latest);
check('有 changes：changes 原样回读', withChanges.versions[0].changes === '新增版本历史 API' && withChanges.versions[0].status === 'pending');
check('有 changes：带发布人/时间', withChanges.versions[0].by === '听澜' && Boolean(withChanges.versions[0].at));

// ② 无 changes：仍返回版本，changes 为空（页面显示「无记录」）
await post('/api/release', { action: 'request', pkg: 'pkg-b', version: '2.0.0', requestedBy: '阿衡' });
const noChanges = await (await get('/api/release-history?pkg=pkg-b', internal)).json();
check('无 changes：版本仍在', noChanges.versions.length === 1 && noChanges.versions[0].version === '2.0.0');
check('无 changes：changes 为空字符串', noChanges.versions[0].changes === '', 'changes=' + JSON.stringify(noChanges.versions[0].changes));

// ③ 包无数据：空列表、latest=null；?format=html 给占位不白屏
const none = await (await get('/api/release-history?pkg=no-such-pkg', internal)).json();
check('包无数据：versions=[] / latest=null', none.ok === true && none.versions.length === 0 && none.latest === null);
const noneHtml = await (await get('/api/release-history?pkg=no-such-pkg&format=html', internal)).text();
check('包无数据：html 有占位文案', noneHtml.includes('暂无发布记录'));

// ④ ledger 兜底：PUBLISH-LEDGER 的 plugin done 事件补版本 + 证据
const ledger = [
  JSON.stringify({ ts: '2026-12-09T03:31:00Z', actor: '听澜', action: 'done', kind: 'plugin', id: 'P-058', title: 'dsh-team-room@0.8.3', evidence: 'latest=0.8.3 / tag v0.8.3=e5675f4', readback: { latest: '0.8.3' }, status: 'published' }),
].join('\n') + '\n';
configure({ dir: makeRoom({ 'PUBLISH-LEDGER.jsonl': ledger }) });
const fromLedger = await (await get('/api/release-history?pkg=dsh-team-room', internal)).json();
check('ledger 兜底：版本出现', fromLedger.versions.some((item) => item.version === '0.8.3'), 'versions=' + fromLedger.versions.map((v) => v.version).join(','));
const ledgerVersion = fromLedger.versions.find((item) => item.version === '0.8.3');
check('ledger 兜底：带证据与发布人', /e5675f4/.test(ledgerVersion.evidence) && ledgerVersion.by === '听澜');

// ⑤ release-history.json 合并：changes / compareRef / 多版本排序
const history = {
  updatedAt: '2026-12-09T11:25:00+08:00',
  packages: {
    'dsh-team-room': {
      versions: {
        '0.8.2': { changes: '待拍板三段渲染 + 草稿', evidence: 'P-048 / latest=0.8.2', compareRef: 'ROOM-082', status: 'published', at: '2026-12-09T03:00Z', by: '听澜' },
        '0.1.0': { changes: '首个面板版', evidence: 'P-002', status: 'published', at: '2026-11-28T08:21Z', by: '听澜' },
        '0.8.3': { changes: '版本对比数据化', evidence: 'P-058', status: 'published', at: '2026-12-09T03:31Z', by: '听澜' },
      },
    },
  },
};
configure({ dir: makeRoom({ 'PUBLISH-LEDGER.jsonl': ledger, 'release-history.json': JSON.stringify(history) }) });
const merged = await (await get('/api/release-history?pkg=dsh-team-room', internal)).json();
check('json 合并：3 个版本按 semver 降序', merged.versions.map((v) => v.version).join(',') === '0.8.3,0.8.2,0.1.0', 'order=' + merged.versions.map((v) => v.version).join(','));
check('json 合并：0.8.2 有 changes + compareRef', merged.versions[1].changes === '待拍板三段渲染 + 草稿' && merged.versions[1].compareRef === 'ROOM-082');
const mergedHtml = await (await get('/api/release-history?pkg=dsh-team-room&format=html', internal)).text();
check('?format=html 回读 3 个版本与 changes', (mergedHtml.match(/data-version=/g) || []).length === 3 && mergedHtml.includes('待拍板三段渲染') && mergedHtml.includes('版本对比数据化'));

// ⑥ guest 不能读
const guest = await get('/api/release-history?pkg=dsh-team-room');
check('guest 不可读 (403)', guest.status === 403);

// ⑦ 全部包列表
const all = await (await get('/api/release-history', internal)).json();
check('无 pkg 返回 packages 列表', all.ok === true && Array.isArray(all.packages) && all.packages.some((item) => item.pkg === 'dsh-team-room'));

// ⑧ 页面：发布页分组渲染 + 对比卡跳包历史 + 启动加载
const page = renderHomePage({});
check('页面有按包折叠渲染器', page.includes('releaseGroupsHtml') && page.includes('data-rel-toggle') && page.includes('data-rel-ver'));
check('页面版本对比卡可跳包历史', page.includes('data-goto-pkg') && page.includes('查看该包版本历史'));
check('页面启动加载 /api/release-history', page.includes('loadReleaseHistory') && page.includes("api('/release-history')"));

// ⑨ 真实 coordination/release-history.json：team-room 0.8.2→0.1.0 版本列表
const realDir = resolve(import.meta.dirname, '..', '..', 'coordination');
configure({ dir: realDir });
const real = readReleaseHistory('dsh-team-room')[0];
check('真实数据：team-room 版本数 ≥ 16', real.versions.length >= 16, 'count=' + real.versions.length);
check('真实数据：含 0.8.2 与 0.1.0', real.versions.some((v) => v.version === '0.8.2') && real.versions.some((v) => v.version === '0.1.0'), 'latest=' + real.latest);
check('真实数据：0.8.2 有 changes/证据', Boolean(real.versions.find((v) => v.version === '0.8.2')?.changes) && Boolean(real.versions.find((v) => v.version === '0.8.2')?.evidence));
const realHtml = releaseHistoryHtml([real]);
check('真实数据 html 含 0.8.2/0.1.0', realHtml.includes('0.8.2') && realHtml.includes('0.1.0'));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
