/**
 * load-earlier-sim.test.mjs — DOM 桩验收 0.9.1「加载更早」
 *
 * 跑页面内联脚本，模拟默认「今天」下点「加载更早」：
 * ① 旧消息出现且 range 下拉变「全部」；② 滚动锚点保持（240 → 240）；
 * ③ 连点两次按 id 去重；④ hasMore=false 显示「没有更多了」；⑤ 轮询重建后位置不变。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { renderHomePage } from '../lib/home.mjs';

const page = renderHomePage({ token: 'test-token' });
const parts = page.split('<script>');
const code = parts[parts.length - 1].split('</script>')[0];

const pad = (value) => String(value).padStart(2, '0');
const localDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const TODAY = localDate(new Date());
const YESTERDAY = localDate(new Date(Date.now() - 86400000));
const todayMessages = Array.from({ length: 8 }, (_, index) => ({
  id: 300 + index, from: '听澜', at: TODAY + 'T12:0' + index + ':00+08:00', channel: 'team', text: 'TODAY-' + (300 + index), mentions: [],
}));
const olderMessages = Array.from({ length: 50 }, (_, index) => ({
  id: 100 + index, from: '阿衡', at: YESTERDAY + 'T10:00:00+08:00', channel: 'team', text: 'OLDER-' + (100 + index), mentions: [],
}));
let olderCalls = 0;

function makeEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, className: '',
    scrollTop: 0, scrollHeight: 1000, clientHeight: 500,
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, v) { if (v === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (v) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    appendChild() {}, addEventListener() {}, removeEventListener() {},
    querySelectorAll() { return []; }, querySelector() { return null; },
  };
}
const els = new Map();
const getEl = (id) => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); };
const tabs = ['timeline', 'topics', 'versions', 'canvas'].map((view) => { const el = makeEl('tab-' + view); el.dataset.view = view; return el; });
const intervals = [];
const sandbox = {
  console,
  document: {
    getElementById: getEl,
    querySelectorAll: (selector) => (selector === '.tab' ? tabs : []),
    querySelector: (selector) => {
      const value = String(selector);
      if (value.includes('room-token')) return { content: 'test-token' };
      if (value.includes('app-version')) return { content: '0.9.1' };
      return null;
    },
    createElement: () => makeEl('x'),
    body: makeEl('body'), documentElement: { style: {} }, addEventListener() {},
  },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  location: { href: 'http://127.0.0.1:4132/team-room/', pathname: '/team-room/', search: '' },
  history: { replaceState() {} },
  navigator: { clipboard: null },
  fetch: async (url) => {
    const target = String(url);
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (target.includes('/api/views-data')) {
      const limit = Number((target.match(/limit=(\d+)/) || [])[1] || 0);
      if (limit === 200) return json({ messages: [{ id: 310, from: '停云', at: TODAY + 'T12:30:00+08:00', channel: 'team', text: 'NEW-310', mentions: [] }], hasMore: false });
      return json({ messages: todayMessages, hasMore: false });
    }
    if (target.includes('/api/messages?before=')) {
      olderCalls += 1;
      return json({ messages: olderMessages, hasMore: olderCalls === 1 });
    }
    if (target.includes('/api/state')) return json({ tasks: [], releases: [], members: [{ name: '听澜' }], roster: { members: [] }, ownership: [], pending: { items: [] }, activities: [], conflicts: [], seen: {} });
    if (target.includes('/api/versions')) return json({ ok: true, items: [] });
    if (target.includes('/api/release-history')) return json({ ok: true, packages: [] });
    if (target.includes('/api/seen')) return json({ ok: true, seen: 1 });
    return json({ ok: false });
  },
  WebSocket: class { constructor() {} close() {} },
  setInterval: (callback, delay) => { intervals.push({ callback, delay }); return intervals.length; },
  clearInterval: () => {},
  setTimeout: (callback) => { callback(); return 0; },
  requestAnimationFrame: (callback) => callback(),
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  Response, URL, URLSearchParams, Date, Math, JSON, Promise, Map, Set, Number, String, Array, Object, RegExp, Error, TextDecoder, TextEncoder,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

const context = vm.createContext(sandbox);
vm.runInContext(code, context, { filename: 'room-page-091.js' });
await new Promise((resolve) => setTimeout(resolve, 400));

const view = getEl('view');
assert.match(view.innerHTML, /TODAY-300/);
assert.doesNotMatch(view.innerHTML, /OLDER-100/, '默认「今天」不应出现昨天消息');

view.scrollTop = 240;
const clickEarlier = () => {
  const button = getEl('loadEarlier');
  assert.equal(typeof button.onclick, 'function', '加载更早按钮应已绑定');
  button.onclick();
};

clickEarlier();
await new Promise((resolve) => setTimeout(resolve, 200));
assert.match(view.innerHTML, /OLDER-100/, '点一次后应出现更早消息');
assert.match(getEl('timeRange').innerHTML, /value="all" selected/, '范围下拉应同步为「全部」');
assert.equal(view.scrollTop, 240, '滚动锚点应保持 240');

const messageCount = (view.innerHTML.match(/class="msg /g) || []).length;
clickEarlier();
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal((view.innerHTML.match(/class="msg /g) || []).length, messageCount, '连点两次不应重复');
assert.match(view.innerHTML, /没有更多了/, 'hasMore=false 应显示「没有更多了」');

// 轮询重建：3s 刷新增量消息 → render 后滚动位置不变（静置 6s 判据的机制）
const refresh = intervals.find((item) => item.delay === 3000);
assert.ok(refresh, '应有 3s 轮询');
const beforeCount = (view.innerHTML.match(/class="msg /g) || []).length;
refresh.callback();
await new Promise((resolve) => setTimeout(resolve, 200));
assert.ok((view.innerHTML.match(/class="msg /g) || []).length >= beforeCount, '刷新后消息不应减少');
assert.equal(view.scrollTop, 240, '轮询重建后滚动位置应保持');

console.log('PASS load-earlier DOM 桩：今天→全部、锚点 240、连点去重、没有更多、轮询不跳');
process.exit(0);
