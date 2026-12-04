/**
 * team-room 0.5.0「视图」页：时间线 / 话题合并 / 版本对比（实时接口、筛选、类型行、时间范围、路径可点）。
 * 独立页面 /team-room/views；不触碰原聊天面板。
 */
export function renderViewsPage() {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>协作室 · 视图</title>
<style>
  :root { --bg:#0f1115; --panel:#151922; --panel2:#1b202b; --line:#262c3a; --text:#d7dce6; --muted:#8a93a6; --accent:#5aa9ff; --ok:#4cc38a; --warn:#e3b341; --bad:#f06a6a; --tagbg:#222a3a; }
  * { box-sizing:border-box; } html,body { margin:0; height:100%; }
  body { background:var(--bg); color:var(--text); font:13px/1.55 "Segoe UI","Microsoft YaHei",system-ui,sans-serif; display:flex; flex-direction:column; height:100vh; overflow:hidden; }
  header { display:flex; align-items:center; gap:12px; padding:10px 14px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:wrap; }
  header h1 { font-size:14px; margin:0; font-weight:600; }
  header .hint { color:var(--muted); font-size:12px; }
  header a.back { color:var(--accent); text-decoration:none; font-size:12px; }
  .tabs { display:flex; gap:6px; margin-left:auto; align-items:center; }
  .tab { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:5px 10px; cursor:pointer; font-size:12px; }
  .tab.active { border-color:var(--accent); color:var(--accent); background:#17233a; }
  select#timeRange { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:4px 6px; font-size:12px; }
  button.refresh { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:4px 8px; font-size:12px; cursor:pointer; }
  .typerow { display:flex; align-items:center; gap:8px; padding:7px 14px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:wrap; }
  .typerow .lbl { color:var(--muted); font-size:12px; }
  .typechip { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:14px; padding:2px 10px; font-size:12px; cursor:pointer; }
  .typechip.on { border-color:var(--accent); color:var(--accent); background:#17233a; }
  .typechip .n { color:var(--muted); font-size:11px; margin-left:4px; }
  .typechip.on .n { color:var(--accent); }
  main { flex:1; display:flex; min-height:0; }
  aside { width:260px; flex:none; border-right:1px solid var(--line); background:var(--panel); padding:10px; overflow:auto; }
  aside h3 { font-size:12px; color:var(--muted); margin:12px 0 6px; font-weight:600; }
  .filter { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:4px 6px; border-radius:6px; cursor:pointer; }
  .filter:hover { background:var(--panel2); } .filter.on { background:#17233a; color:var(--accent); }
  .filter .count { color:var(--muted); font-size:11px; } .filter.on .count { color:var(--accent); }
  section.view { flex:1; overflow:auto; padding:12px 14px; min-width:0; }
  .datehead { color:var(--muted); font-size:12px; font-weight:600; margin:14px 0 8px; padding:4px 8px; background:var(--panel2); border-radius:6px; border:1px solid var(--line); }
  .msg { border:1px solid var(--line); border-radius:8px; padding:8px 10px; margin-bottom:8px; background:var(--panel); }
  .msg.boss { border-left:3px solid var(--warn); }
  .msg .top { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .who { font-weight:600; } .time { color:var(--muted); font-size:11px; }
  .badge { border-radius:5px; padding:1px 6px; font-size:11px; background:var(--tagbg); color:var(--muted); }
  .badge.派单 { color:var(--accent); } .badge.汇报 { color:var(--ok); } .badge.决策 { color:var(--warn); } .badge.事故 { color:var(--bad); }
  .tasklink { color:var(--muted); font-size:11px; }
  .body { margin-top:4px; color:#c6ccd8; }
  .files { display:flex; flex-wrap:wrap; gap:6px; margin-top:5px; }
  .filechip { border:1px solid var(--line); border-radius:5px; padding:1px 6px; font-size:11px; color:var(--muted); cursor:pointer; text-decoration:none; }
  .filechip:hover { color:var(--accent); border-color:var(--accent); }
  .filechip.missing { color:var(--bad); border-color:var(--bad); }
  .copybtn { border:1px solid var(--line); background:var(--panel2); color:var(--muted); border-radius:5px; padding:1px 6px; font-size:11px; cursor:pointer; }
  .copybtn:hover { color:var(--text); }
  .topic { border:1px solid var(--line); border-radius:8px; margin-bottom:8px; background:var(--panel); }
  .topic .head { display:flex; align-items:center; gap:10px; padding:8px 10px; cursor:pointer; flex-wrap:wrap; }
  .topic .head:hover { background:var(--panel2); }
  .topic .arrow { color:var(--muted); transition:transform .15s; }
  .topic.open .arrow { transform:rotate(90deg); }
  .topic .inner { display:none; padding:0 10px 10px; }
  .topic.open .inner { display:block; }
  .topic .count { margin-left:auto; color:var(--muted); font-size:11px; }
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .card { border:1px solid var(--line); border-radius:8px; background:var(--panel); padding:10px; }
  .card h4 { margin:0 0 6px; font-size:12px; color:var(--muted); font-weight:600; }
  .card.v1 { border-left:3px solid var(--bad); } .card.v2 { border-left:3px solid var(--ok); }
  .empty { color:var(--muted); padding:30px; text-align:center; }
  .conn { color:var(--muted); font-size:11px; }
</style></head>
<body>
<header>
  <h1>协作室 · 视图</h1>
  <a class="back" href="../">← 回主聊天室</a>
  <span class="hint">实时数据（同源 /api/views-data）</span>
  <div class="tabs">
    <button class="tab active" data-view="timeline">时间线</button>
    <select id="timeRange" title="时间范围"></select>
    <button class="tab" data-view="topics">话题合并</button>
    <button class="tab" data-view="versions">版本对比</button>
    <button class="refresh" id="refreshBtn" title="立即刷新">⟳ 刷新</button>
  </div>
</header>
<div class="typerow" id="typeRow"></div>
<main><aside id="filters"></aside><section class="view" id="view"></section></main>
<div id="stats" style="padding:6px 14px;border-top:1px solid var(--line);color:var(--muted);font-size:11px"></div>
<script>
const API_BASE = window.location.pathname.indexOf('/team-room') === 0 ? '/team-room/api' : '/api';
const VERSIONS = [
  { task: 'I-18', title: '假绿灯口播：无出处 → 可发', v1: { label: 'v1 · 旧版（无出处）', quote: '上架预检 17 项全绿，结果照样被拒。' }, v2: { label: 'v2 · 改口后', quote: '上架预检 17 项全绿。但这 17 项只覆盖一部分——全绿不等于能上架。' } },
  { task: 'I-03', title: 'team-room 0.4.0：装包 → 只重启', v1: { label: 'v1 · install_bundle + 重启', quote: '先备份工作区，再 install_bundle npm:dsh-team-room@0.4.0。' }, v2: { label: 'v2 · 只重启（最终）', quote: '不装包，只重启。Junction 指向工作区，工作区已经是 0.4.0。' } },
  { task: 'I-16', title: '断链误报：改 ignore → 修正则', v1: { label: 'v1 · 加 ignore', quote: '把 .jsonl 那 4 条加进 ignore。' }, v2: { label: 'v2 · 修正则（最终）', quote: 'alternation 里 json 排在 jsonl 前；改成 jsonl|json 并加回归用例。' } }
];
let MESSAGES = [];
const state = { view: 'timeline', person: null, type: null, task: null, range: 'today', open: new Set() };
const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toLocal = (iso) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
function classify(text) {
  if (/(事故|出事了|RCA|重复回复|传错版本)/.test(text)) return '事故';
  if (/(派单|新单|开工信号|现在做|老板要|老板改口|你负责)/.test(text)) return '派单';
  if (/(【审】|批了|定死|裁决|闭环|改口|决定|结论|判据)/.test(text)) return '决策';
  if (/(【完】|已交付|已办|修好|建好|已发|OK|PASS|回读通过|已完成|done)/.test(text)) return '汇报';
  return '讨论';
}
function extractTask(text) {
  const issue = text.match(/\\bI-\\d+\\b/);
  if (issue) return issue[0];
  const id = text.match(/#(\\d{3,})/);
  return id ? '#' + id[1] : '其他';
}
function normalize(raw) {
  return raw.map((m) => {
    const text = String(m.text ?? '').replace(/\\s+/g, ' ').trim();
    return { id: m.id, at: toLocal(m.at), from: m.from === 'human' ? '老板' : m.from, channel: m.channel, type: classify(text), task: extractTask(text), text, files: m.files || [] };
  });
}
async function loadAll() {
  let all = [];
  let before = 0;
  for (let page = 0; page < 10; page += 1) {
    const res = await fetch(API_BASE + '/views-data?limit=500' + (before ? '&before=' + before : ''));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const batch = Array.isArray(data.messages) ? data.messages : [];
    if (!batch.length) break;
    all = [...batch, ...all];
    before = batch[0].id;
    if (!data.hasMore) break;
  }
  MESSAGES = normalize(all);
}
async function refreshNew() {
  const newest = MESSAGES.length ? Math.max(...MESSAGES.map((m) => m.id)) : 0;
  const res = await fetch(API_BASE + '/views-data?limit=200');
  if (!res.ok) return;
  const data = await res.json();
  const batch = normalize(Array.isArray(data.messages) ? data.messages : []);
  const byId = new Map(MESSAGES.map((m) => [m.id, m]));
  let added = 0;
  for (const m of batch) if (!byId.has(m.id)) { byId.set(m.id, m); added += 1; }
  MESSAGES = [...byId.values()].sort((a, b) => b.id - a.id);
  if (added) render();
}
const newestTs = () => (MESSAGES.length ? Date.parse(MESSAGES[0].at.replace(' ', 'T') + '+08:00') : 0);
function tsOf(m) { return Date.parse(m.at.replace(' ', 'T') + '+08:00'); }
function inRange(m) {
  if (state.range === 'all') return true;
  const newest = newestTs();
  if (state.range === 'today') return m.at.slice(0, 10) === toLocal(new Date().toISOString()).slice(0, 10);
  const days = state.range === 'd7' ? 7 : 3;
  return tsOf(m) >= newest - days * 86400000;
}
function filtered() {
  return MESSAGES.filter((m) => {
    if (state.person && m.from !== state.person) return false;
    if (state.type && m.type !== state.type) return false;
    if (state.task && m.task !== state.task) return false;
    if (!inRange(m)) return false;
    return true;
  }).sort((a, b) => b.id - a.id);
}
function counts(key) {
  const map = new Map();
  for (const m of MESSAGES) map.set(m[key], (map.get(m[key]) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}
function renderFilters() {
  const groups = [['人', 'person', counts('from')], ['任务 id', 'task', counts('task').slice(0, 20)]];
  el('filters').innerHTML = groups.map(([label, key, items]) => '<h3>' + label + '</h3>' + items.map(([value, count]) =>
    '<div class="filter ' + (state[key] === value ? 'on' : '') + '" data-key="' + key + '" data-value="' + esc(value) + '"><span>' + esc(String(value)) + '</span><span class="count">' + count + '</span></div>').join('')).join('') +
    '<div style="color:var(--muted);font-size:11px;margin-top:8px">计数按当前已加载消息；点已选项取消。</div>';
  for (const node of document.querySelectorAll('.filter')) {
    node.onclick = () => { const key = node.dataset.key; state[key] = state[key] === node.dataset.value ? null : node.dataset.value; render(); };
  }
}
function renderTypeRow() {
  const items = counts('type');
  el('typeRow').innerHTML = '<span class="lbl">类型</span>' + items.map(([type, n]) =>
    '<button class="typechip ' + (state.type === type ? 'on' : '') + '" data-type="' + esc(type) + '">' + esc(type) + '<span class="n">' + n + '</span></button>').join('') +
    '<button class="typechip ' + (state.type === null ? 'on' : '') + '" data-type="">全部<span class="n">' + MESSAGES.length + '</span></button>';
  for (const node of document.querySelectorAll('.typechip')) node.onclick = () => { state.type = node.dataset.type || null; render(); };
  const sel = el('timeRange');
  const labels = { today: '今天', d3: '3 天', d7: '7 天', all: '全部' };
  const counts2 = Object.keys(labels).map((key) => {
    const saved = state.range; state.range = key;
    const n = MESSAGES.filter(inRange).length;
    state.range = saved;
    return '<option value="' + key + '" ' + (state.range === key ? 'selected' : '') + '>' + labels[key] + '（' + n + ' 条）</option>';
  }).join('');
  sel.innerHTML = counts2;
  sel.onchange = () => { state.range = sel.value; render(); };
}
function msgHtml(m) {
  const files = (m.files || []).length ? '<div class="files">' + m.files.map((f) => f.exists
    ? '<a class="filechip" href="' + esc(f.href) + '" target="_blank" rel="noreferrer">📄 ' + esc(f.rel) + '</a><button class="copybtn" data-copy="' + esc(f.abs) + '">复制路径</button>'
    : '<span class="filechip missing">📄 ' + esc(f.rel) + '（文件不存在）</span><button class="copybtn" data-copy="' + esc(f.abs) + '">复制路径</button>').join('') + '</div>' : '';
  return '<div class="msg ' + (m.channel === 'boss' ? 'boss' : '') + '"><div class="top"><span class="who">' + esc(m.from) + '</span><span class="time">' + esc(m.at) + '</span><span class="badge ' + esc(m.type) + '">' + esc(m.type) + '</span><span class="tasklink">' + esc(m.task) + (m.channel === 'boss' ? ' · 老板频道' : '') + '</span></div><div class="body">' + esc(m.text) + '</div>' + files + '</div>';
}
function renderTimeline(rows) {
  if (!rows.length) return '<div class="empty">没有匹配的消息</div>';
  const out = [];
  let date = ''; let count = 0;
  for (const m of rows) {
    const d = m.at.slice(0, 10);
    if (d !== date) { if (date) out.push('<div class="datehead">📅 ' + date + ' · ' + count + ' 条</div>'); date = d; count = 0; }
    count += 1;
    out.push(msgHtml(m));
  }
  if (date) out.push('<div class="datehead">📅 ' + date + ' · ' + count + ' 条</div>');
  return out.join('');
}
function renderTopics(rows) {
  const groups = new Map();
  for (const m of rows) { if (!groups.has(m.task)) groups.set(m.task, []); groups.get(m.task).push(m); }
  if (!groups.size) return '<div class="empty">没有匹配的话题</div>';
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([task, list]) => {
    list.sort((a, b) => a.id - b.id);
    const chain = ['派单', '汇报', '决策', '事故'].map((t) => { const n = list.filter((m) => m.type === t).length; return n ? t + ' ' + n : ''; }).filter(Boolean).join(' → ');
    const open = state.open.has(task);
    return '<div class="topic ' + (open ? 'open' : '') + '" data-task="' + esc(task) + '"><div class="head"><span class="arrow">▶</span><b>' + esc(task) + '</b><span class="badge">' + esc(chain || '无分类') + '</span><span class="count">' + list.length + ' 条</span></div><div class="inner">' + list.map(msgHtml).join('') + '</div></div>';
  }).join('');
}
function renderVersions(rows) {
  const tasks = new Set(rows.map((m) => m.task));
  const html = VERSIONS.filter((p) => tasks.has(p.task)).map((p) => '<div class="card" style="margin-bottom:10px"><h4>' + esc(p.task) + ' · ' + esc(p.title) + '</h4><div class="pair"><div class="card v1"><h4>' + esc(p.v1.label) + '</h4><div>「' + esc(p.v1.quote) + '」</div></div><div class="card v2"><h4>' + esc(p.v2.label) + '</h4><div>「' + esc(p.v2.quote) + '」</div></div></div></div>').join('');
  return html || '<div class="empty">当前筛选下没有可对比的版本（换「全部」或选 I-18 / I-03 / I-16）</div>';
}
function render() {
  renderFilters();
  renderTypeRow();
  const rows = filtered();
  el('view').innerHTML = state.view === 'timeline' ? renderTimeline(rows) : state.view === 'topics' ? renderTopics(rows) : renderVersions(rows);
  if (state.view === 'topics') {
    for (const node of document.querySelectorAll('.topic')) {
      node.querySelector('.head').onclick = () => { const task = node.dataset.task; if (state.open.has(task)) state.open.delete(task); else state.open.add(task); render(); };
    }
  }
  for (const node of document.querySelectorAll('[data-copy]')) {
    node.onclick = () => {
      const text = node.dataset.copy;
      const done = () => { node.textContent = '✅ 已复制'; setTimeout(() => { node.textContent = '复制路径'; }, 1200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
    };
  }
  const people = [...MESSAGES.reduce((map, m) => map.set(m.from, (map.get(m.from) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const types = [...MESSAGES.reduce((map, m) => map.set(m.type, (map.get(m.type) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1]);
  el('stats').textContent = '统计：总 ' + MESSAGES.length + ' 条 ｜ 按人 top5：' + people.map(([n, c]) => n + ' ' + c).join('、') + ' ｜ 按类型：' + types.map(([t, c]) => t + ' ' + c).join('、');
  for (const tab of document.querySelectorAll('.tab')) tab.classList.toggle('active', tab.dataset.view === state.view);
}
for (const tab of document.querySelectorAll('.tab')) tab.onclick = () => { state.view = tab.dataset.view; render(); };
el('refreshBtn').onclick = () => { loadAll().then(render).catch(() => {}); };
(async () => {
  try { await loadAll(); render(); } catch (error) { el('view').innerHTML = '<div class="empty">加载失败：' + esc(error.message) + '</div>'; }
  setInterval(() => { refreshNew().catch(() => {}); }, 3000);
})();
</script></body></html>`;
}
