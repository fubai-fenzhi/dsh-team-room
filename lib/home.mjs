/**
 * team-room 0.5.1 首页：新布局（消息流 + 内置聊天 + 三 tab + 右侧抽屉）。
 * 数据：/api/views-data（实时消息）+ /api/state（任务/发布/成员/归属等元数据）；接口未改。
 */
export function renderHomePage() {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>协作室</title>
<style>
  :root { --bg:#0f1115; --panel:#151922; --panel2:#1b202b; --line:#262c3a; --text:#d7dce6; --muted:#8a93a6; --accent:#5aa9ff; --ok:#4cc38a; --warn:#e3b341; --bad:#f06a6a; --tagbg:#222a3a; }
  * { box-sizing:border-box; } html,body { margin:0; height:100%; }
  body { background:var(--bg); color:var(--text); font:13px/1.55 "Segoe UI","Microsoft YaHei",system-ui,sans-serif; display:flex; flex-direction:column; height:100vh; overflow:hidden; }
  header { display:flex; align-items:center; gap:10px; padding:8px 12px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:wrap; }
  header h1 { font-size:14px; margin:0; font-weight:600; }
  header .hint { color:var(--muted); font-size:11px; }
  .tabs { display:flex; gap:6px; margin-left:auto; align-items:center; }
  .tab { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:4px 9px; cursor:pointer; font-size:12px; }
  .tab.active { border-color:var(--accent); color:var(--accent); background:#17233a; }
  .panels { display:flex; gap:5px; align-items:center; flex-wrap:wrap; }
  .ptab { background:transparent; color:var(--muted); border:1px solid var(--line); border-radius:6px; padding:2px 8px; font-size:12px; cursor:pointer; }
  .ptab.on { color:var(--accent); border-color:var(--accent); background:#17233a; }
  select#timeRange { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:3px 5px; font-size:12px; }
  button.iconbtn { background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:4px 8px; font-size:12px; cursor:pointer; }
  .typerow { display:flex; align-items:center; gap:7px; padding:6px 12px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:wrap; }
  .typerow .lbl { color:var(--muted); font-size:12px; }
  .typechip { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:14px; padding:1px 9px; font-size:12px; cursor:pointer; }
  .typechip.on { border-color:var(--accent); color:var(--accent); background:#17233a; }
  .typechip .n { color:var(--muted); font-size:11px; margin-left:4px; }
  .conflict { background:#3a1f1f; color:var(--bad); border-bottom:1px solid var(--line); padding:5px 12px; font-size:12px; }
  main { flex:1; display:flex; min-height:0; position:relative; }
  aside { width:230px; flex:none; border-right:1px solid var(--line); background:var(--panel); padding:8px; overflow:auto; }
  aside h3 { font-size:11px; color:var(--muted); margin:10px 0 4px; font-weight:600; }
  .filter { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:3px 5px; border-radius:5px; cursor:pointer; font-size:12px; }
  .filter:hover { background:var(--panel2); } .filter.on { background:#17233a; color:var(--accent); }
  .filter .count { color:var(--muted); font-size:11px; }
  .center { flex:1; display:flex; flex-direction:column; min-width:0; }
  section.view { flex:1; overflow:auto; padding:10px 12px; }
  .datehead { color:var(--muted); font-size:12px; font-weight:600; margin:12px 0 6px; padding:3px 8px; background:var(--panel2); border-radius:6px; border:1px solid var(--line); }
  .msg { border:1px solid var(--line); border-radius:8px; padding:7px 10px; margin-bottom:7px; background:var(--panel); }
  .msg.boss { border-left:3px solid var(--warn); }
  .msg .top { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .who { font-weight:600; } .time { color:var(--muted); font-size:11px; }
  .badge { border-radius:5px; padding:1px 6px; font-size:11px; background:var(--tagbg); color:var(--muted); }
  .badge.派单 { color:var(--accent); } .badge.汇报 { color:var(--ok); } .badge.决策 { color:var(--warn); } .badge.事故 { color:var(--bad); }
  .body { margin-top:3px; color:#c6ccd8; white-space:pre-wrap; }
  .files { display:flex; flex-wrap:wrap; gap:5px; margin-top:4px; }
  .filechip { border:1px solid var(--line); border-radius:5px; padding:1px 6px; font-size:11px; color:var(--muted); text-decoration:none; }
  .filechip:hover { color:var(--accent); border-color:var(--accent); }
  .filechip.missing { color:var(--bad); border-color:var(--bad); }
  .copybtn { border:1px solid var(--line); background:var(--panel2); color:var(--muted); border-radius:5px; padding:1px 6px; font-size:11px; cursor:pointer; }
  .topic { border:1px solid var(--line); border-radius:8px; margin-bottom:7px; background:var(--panel); }
  .topic .head { display:flex; align-items:center; gap:8px; padding:7px 9px; cursor:pointer; flex-wrap:wrap; }
  .topic .head:hover { background:var(--panel2); }
  .topic .arrow { color:var(--muted); }
  .topic.open .arrow { transform:rotate(90deg); }
  .topic .inner { display:none; padding:0 9px 9px; }
  .topic.open .inner { display:block; }
  .topic .count { margin-left:auto; color:var(--muted); font-size:11px; }
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .card { border:1px solid var(--line); border-radius:8px; background:var(--panel); padding:9px; }
  .card h4 { margin:0 0 5px; font-size:12px; color:var(--muted); }
  .card.v1 { border-left:3px solid var(--bad); } .card.v2 { border-left:3px solid var(--ok); }
  .composer { display:flex; gap:8px; padding:8px 12px; border-top:1px solid var(--line); background:var(--panel); position:relative; }
  .composer textarea { flex:1; height:38px; resize:vertical; background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:6px 8px; font:inherit; }
  .composer textarea:focus { outline:1px solid var(--accent); }
  .aclist { position:absolute; left:12px; bottom:56px; background:var(--panel2); border:1px solid var(--line); border-radius:7px; min-width:180px; max-height:200px; overflow:auto; display:none; z-index:8; }
  .aclist.open { display:block; }
  .aclist .ac { padding:5px 9px; font-size:12px; cursor:pointer; }
  .aclist .ac:hover, .aclist .ac.sel { background:#17233a; color:var(--accent); }
  .badge-dot { display:none; min-width:16px; height:16px; line-height:16px; border-radius:8px; background:var(--bad); color:#fff; font-size:10px; text-align:center; padding:0 4px; margin-left:4px; }
  .badge-dot.show { display:inline-block; }
  body.theme-light { --bg:#f6f7f9; --panel:#ffffff; --panel2:#eef1f5; --line:#dde2e9; --text:#1f2329; --muted:#7a828e; --accent:#1a73e8; --tagbg:#e8edf5; }
  body.theme-ink { --bg:#000000; --panel:#0b0b0b; --panel2:#151515; --line:#262626; --text:#e6e6e6; --muted:#8c8c8c; --accent:#c9c9c9; --tagbg:#1c1c1c; }
  body.theme-warm { --bg:#141210; --panel:#1c1915; --panel2:#252019; --line:#3a332a; --text:#e8e0d4; --muted:#a39a8b; --accent:#d8a657; --tagbg:#2a241d; }
  .settingrow { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 4px; border-bottom:1px solid var(--line); font-size:12px; }
  .themebtn { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:6px; padding:3px 8px; font-size:12px; cursor:pointer; }
  .themebtn.on { border-color:var(--accent); color:var(--accent); }
  .composer button { background:#1d4f8a; color:#fff; border:0; border-radius:7px; padding:0 14px; cursor:pointer; }
  .drawer { position:absolute; top:0; right:0; bottom:0; width:420px; background:var(--panel); border-left:1px solid var(--line); display:none; flex-direction:column; z-index:5; }
  .drawer.open { display:flex; }
  .drawer .dhead { display:flex; align-items:center; gap:6px; padding:8px; border-bottom:1px solid var(--line); flex-wrap:wrap; }
  .drawer .dbody { flex:1; overflow:auto; padding:8px; }
  .dtab { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:6px; padding:3px 8px; font-size:12px; cursor:pointer; }
  .dtab.on { border-color:var(--accent); color:var(--accent); }
  .rowitem { border-bottom:1px solid var(--line); padding:6px 4px; font-size:12px; }
  .rowitem .meta { color:var(--muted); font-size:11px; }
  .rowitem button { margin-top:4px; border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:5px; padding:1px 7px; font-size:11px; cursor:pointer; }
  .empty { color:var(--muted); padding:24px; text-align:center; }
  #stats { padding:5px 12px; border-top:1px solid var(--line); color:var(--muted); font-size:11px; }
</style></head>
<body>
<header>
  <h1>协作室</h1>
  <span class="hint">实时 · 3s 增量</span>
  <div class="panels">
    <button class="ptab" data-dtab="boss">老板<span class="badge-dot" id="badgeBoss"></span></button>
    <button class="ptab" data-dtab="tasks">任务</button>
    <button class="ptab" data-dtab="releases">发布</button>
    <button class="ptab" data-dtab="members">成员</button>
    <button class="ptab" data-dtab="ownership">归属</button>
    <button class="ptab" data-dtab="pending">待拍板<span class="badge-dot" id="badgePending"></span></button>
    <button class="ptab" data-dtab="activity">活动</button>
  </div>
  <div class="tabs">
    <button class="tab active" data-view="timeline">时间线</button>
    <select id="timeRange"></select>
    <button class="tab" data-view="topics">话题合并</button>
    <button class="tab" data-view="versions">版本对比</button>
    <button class="iconbtn" id="refreshBtn">⟳</button>
    <button class="iconbtn" id="drawerBtn">⚙ 设置</button>
  </div>
</header>
<div class="typerow" id="typeRow"></div>
<div class="conflict" id="conflictBar" style="display:none"></div>
<main>
  <aside id="filters"></aside>
  <div class="center">
    <section class="view" id="view"></section>
    <div class="composer">
      <textarea id="text" rows="1" placeholder="说点什么…（@ 补全，Enter 发送，Shift+Enter 换行）"></textarea>
      <button id="sendBtn">发送</button>
      <div class="aclist" id="aclist"></div>
    </div>
  </div>
  <div class="drawer" id="drawer">
    <div class="dhead">
      <b id="drawerTitle" style="font-size:13px">面板</b>
      <button class="iconbtn" id="drawerClose" style="margin-left:auto">✕</button>
    </div>
    <div class="dbody" id="drawerBody"></div>
  </div>
</main>
<div id="stats"></div>
<script>
const API_BASE = window.location.pathname.indexOf('/team-room') === 0 ? '/team-room/api' : '/api';
const VERSIONS = [
  { task: 'I-18', title: '假绿灯口播：无出处 → 可发', v1: { label: 'v1 · 旧版（无出处）', quote: '上架预检 17 项全绿，结果照样被拒。' }, v2: { label: 'v2 · 改口后', quote: '上架预检 17 项全绿。但这 17 项只覆盖一部分——全绿不等于能上架。' } },
  { task: 'I-03', title: 'team-room 0.4.0：装包 → 只重启', v1: { label: 'v1 · install_bundle + 重启', quote: '先备份工作区，再 install_bundle npm:dsh-team-room@0.4.0。' }, v2: { label: 'v2 · 只重启（最终）', quote: '不装包，只重启。Junction 指向工作区，工作区已经是 0.4.0。' } },
  { task: 'I-16', title: '断链误报：改 ignore → 修正则', v1: { label: 'v1 · 加 ignore', quote: '把 .jsonl 那 4 条加进 ignore。' }, v2: { label: 'v2 · 修正则（最终）', quote: 'alternation 里 json 排在 jsonl 前；改成 jsonl|json 并加回归用例。' } }
];
const SETTINGS_KEY = 'roomSettings';
const settings = (() => {
  try { return { theme: 'darkblue', notify: true, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')) }; }
  catch { return { theme: 'darkblue', notify: true }; }
})();
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
function applyTheme() {
  document.body.className = 'theme-' + settings.theme;
  for (const node of document.querySelectorAll('.themebtn')) node.classList.toggle('on', node.dataset.theme === settings.theme);
}
function seenKey(key) { return 'roomSeen-' + key; }
function seenId(key) { return Number(localStorage.getItem(seenKey(key)) || 0); }
function markSeen(key, id) { try { localStorage.setItem(seenKey(key), String(id)); } catch { /* ignore */ } }
let MESSAGES = [];
let META = { tasks: [], releases: [], members: [], roster: { members: [] }, ownership: [], pending: { items: [] }, activities: [], conflicts: [] };
const state = { view: 'timeline', person: null, type: null, task: null, range: 'today', open: new Set(), dtab: 'tasks', drawer: false };
const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toLocal = (iso) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const fmt = (iso) => (iso ? toLocal(iso) : '');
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
async function api(path, body) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const res = await fetch(API_BASE + path, options);
  return res.json();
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
async function loadMeta() {
  try {
    const data = await api('/state?limit=200');
    META = {
      tasks: data.tasks || [], releases: data.releases || [], members: data.members || [], roster: data.roster || { members: [] },
      ownership: data.ownership || [], pending: data.pending || { items: [] }, activities: data.activities || [], conflicts: data.conflicts || [],
    };
  } catch { /* 元数据失败不影响消息流 */ }
}
async function refreshNew() {
  try {
    const data = await (await fetch(API_BASE + '/views-data?limit=200')).json();
    const batch = normalize(Array.isArray(data.messages) ? data.messages : []);
    const byId = new Map(MESSAGES.map((m) => [m.id, m]));
    let added = 0;
    for (const m of batch) if (!byId.has(m.id)) { byId.set(m.id, m); added += 1; }
    MESSAGES = [...byId.values()].sort((a, b) => b.id - a.id);
    if (added) render();
  } catch { /* ignore */ }
}
const tsOf = (m) => Date.parse(m.at.replace(' ', 'T') + '+08:00');
const newestTs = () => (MESSAGES.length ? tsOf(MESSAGES[0]) : 0);
function inRange(m) {
  if (state.range === 'all') return true;
  if (state.range === 'today') return m.at.slice(0, 10) === toLocal(new Date().toISOString()).slice(0, 10);
  const days = state.range === 'd7' ? 7 : 3;
  return tsOf(m) >= newestTs() - days * 86400000;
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
function counts(items, key) {
  const map = new Map();
  for (const item of items) map.set(item[key], (map.get(item[key]) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}
function renderFilters() {
  const groups = [['人', 'person', counts(MESSAGES, 'from')], ['任务 id', 'task', counts(MESSAGES, 'task').slice(0, 20)]];
  el('filters').innerHTML = groups.map(([label, key, items]) => '<h3>' + label + '</h3>' + items.map(([value, n]) =>
    '<div class="filter ' + (state[key] === value ? 'on' : '') + '" data-key="' + key + '" data-value="' + esc(value) + '"><span>' + esc(String(value)) + '</span><span class="count">' + n + '</span></div>').join('')).join('');
  for (const node of document.querySelectorAll('.filter')) node.onclick = () => { const key = node.dataset.key; state[key] = state[key] === node.dataset.value ? null : node.dataset.value; render(); };
}
function renderTypeRow() {
  const items = counts(MESSAGES, 'type');
  el('typeRow').innerHTML = '<span class="lbl">类型</span>' + items.map(([type, n]) =>
    '<button class="typechip ' + (state.type === type ? 'on' : '') + '" data-type="' + esc(type) + '">' + esc(type) + '<span class="n">' + n + '</span></button>').join('') +
    '<button class="typechip ' + (state.type === null ? 'on' : '') + '" data-type="">全部<span class="n">' + MESSAGES.length + '</span></button>';
  for (const node of document.querySelectorAll('.typechip')) node.onclick = () => { state.type = node.dataset.type || null; render(); };
  const labels = { today: '今天', d3: '3 天', d7: '7 天', all: '全部' };
  const sel = el('timeRange');
  sel.innerHTML = Object.keys(labels).map((key) => {
    const saved = state.range; state.range = key;
    const n = MESSAGES.filter(inRange).length; state.range = saved;
    return '<option value="' + key + '" ' + (state.range === key ? 'selected' : '') + '>' + labels[key] + '（' + n + ' 条）</option>';
  }).join('');
  sel.onchange = () => { state.range = sel.value; render(); };
  const conflict = el('conflictBar');
  if (META.conflicts && META.conflicts.length) {
    conflict.style.display = '';
    conflict.textContent = '重复开工：' + META.conflicts.map((c) => c.product + '（' + (c.names || []).join('、') + '）').join('；');
  } else conflict.style.display = 'none';
}
function msgHtml(m) {
  const files = (m.files || []).length ? '<div class="files">' + m.files.map((f) => f.exists
    ? '<a class="filechip" href="' + esc(f.href) + '" target="_blank" rel="noreferrer">📄 ' + esc(f.rel) + '</a><button class="copybtn" data-copy="' + esc(f.abs) + '">复制路径</button>'
    : '<span class="filechip missing">📄 ' + esc(f.rel) + '（文件不存在）</span><button class="copybtn" data-copy="' + esc(f.abs) + '">复制路径</button>').join('') + '</div>' : '';
  return '<div class="msg ' + (m.channel === 'boss' ? 'boss' : '') + '"><div class="top"><span class="who">' + esc(m.from) + '</span><span class="time">' + esc(m.at) + '</span><span class="badge ' + esc(m.type) + '">' + esc(m.type) + '</span><span class="tasklink" style="color:var(--muted);font-size:11px">' + esc(m.task) + (m.channel === 'boss' ? ' · 老板频道' : '') + '</span></div><div class="body">' + esc(m.text) + '</div>' + files + '</div>';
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
  const html = VERSIONS.filter((p) => tasks.has(p.task)).map((p) => '<div class="card" style="margin-bottom:8px"><h4>' + esc(p.task) + ' · ' + esc(p.title) + '</h4><div class="pair"><div class="card v1"><h4>' + esc(p.v1.label) + '</h4><div>「' + esc(p.v1.quote) + '」</div></div><div class="card v2"><h4>' + esc(p.v2.label) + '</h4><div>「' + esc(p.v2.quote) + '」</div></div></div></div>').join('');
  return html || '<div class="empty">当前筛选下没有可对比的版本</div>';
}
function renderDrawer() {
  const kinds = {
    boss: ['老板频道', MESSAGES.filter((m) => m.channel === 'boss').map((m) => '<div class="rowitem"><b>' + esc(m.from) + '</b> <span class="meta">' + esc(m.at) + '</span><div>' + esc(m.text) + '</div></div>')],
    tasks: ['任务', META.tasks.map((t) => '<div class="rowitem"><b>' + esc(t.pkg || '') + '</b> <span class="meta">' + esc(t.status || '') + ' · ' + esc(t.assignedTo || t.owner || '') + '</span><div>' + esc(t.goal || '') + '</div><button data-task-act="claim" data-id="' + t.id + '">认领</button> <button data-task-act="done" data-id="' + t.id + '">完成</button></div>')],
    releases: ['发布请求', META.releases.map((r) => '<div class="rowitem"><b>' + esc(r.pkg) + '</b> ' + esc(r.version) + ' <span class="meta">' + esc(r.kind || 'plugin') + ' · ' + esc(r.status) + ' · ' + esc(r.requestedBy || '') + '</span>' + (r.status === 'pending' ? ' <button data-rel-act="approve" data-id="' + r.id + '">批准</button> <button data-rel-act="reject" data-id="' + r.id + '">拒绝</button>' : '') + '</div>')],
    members: ['成员', (META.roster.members || []).map((m) => '<div class="rowitem"><b>' + esc(m.name) + '</b> <span class="meta">' + esc(m.current ? m.current.status + ' · ' + m.current.text : (m.role || '')) + '</span></div>')],
    ownership: ['归属', META.ownership.map((o) => '<div class="rowitem"><b>' + esc(o.product) + '</b> → ' + esc(o.owner) + ' <span class="meta">' + esc((o.match || []).join('、')) + '</span></div>')],
    pending: ['待拍板', '<div id="pendingList">' + (META.pending.items || []).map((p) => '<div class="rowitem"><b>' + esc(p.id) + '</b> ' + esc(p.title || '') + ' <span class="meta">' + esc(p.status || '') + '</span><div><input data-reply-input="' + esc(p.id) + '" placeholder="选项/已阅" style="background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:5px;padding:2px 6px;font-size:11px" /> <button data-reply="' + esc(p.id) + '">发到老板频道</button></div></div>').join('') + '</div>'],
    activity: ['活动', META.activities.slice(-30).reverse().map((a) => '<div class="rowitem"><b>' + esc(a.from) + '</b> <span class="meta">' + esc(a.status + ' · ' + fmt(a.at)) + '</span><div>' + esc(a.text) + '</div></div>')],
    settings: ['设置', [
      '<div class="settingrow"><span>外观</span><span>' + [['darkblue', '暗夜蓝'], ['light', '浅色'], ['ink', '墨水黑'], ['warm', '暖灰']].map(([key, label]) => '<button class="themebtn ' + (settings.theme === key ? 'on' : '') + '" data-theme="' + key + '">' + label + '</button>').join(' ') + '</span></div>',
      '<div class="settingrow"><span>通知（红点）</span><label><input type="checkbox" id="notifyToggle" ' + (settings.notify ? 'checked' : '') + ' /> 开启</label></div>',
      '<div class="settingrow"><span>版本</span><span class="meta">dsh-team-room 0.5.3 · 视图/聊天/面板</span></div>',
      '<div class="settingrow"><span>关于</span><span class="meta">本地协作室：数据只在本机 3099/DSH webServer</span></div>',
    ]],
  };
  const [title, rows] = kinds[state.dtab] || kinds.tasks;
  el('drawerTitle').textContent = title;
  el('drawerBody').innerHTML = rows.join('') || '<div class="empty">暂无</div>';
  for (const node of document.querySelectorAll('.themebtn')) {
    node.onclick = () => { settings.theme = node.dataset.theme; saveSettings(); applyTheme(); render(); };
  }
  const notify = el('notifyToggle');
  if (notify) notify.onchange = () => { settings.notify = notify.checked; saveSettings(); render(); };
  for (const node of document.querySelectorAll('[data-task-act]')) {
    node.onclick = async () => {
      const who = prompt('以谁的身份？', '阿衡');
      if (!who) return;
      const text = node.dataset.taskAct === 'done' ? (prompt('完成说明', '') || 'done') : '已认领';
      await api('/report', { taskId: Number(node.dataset.id), from: who, status: node.dataset.taskAct === 'done' ? 'done' : 'started', text });
      await loadMeta(); render();
    };
  }
  for (const node of document.querySelectorAll('[data-rel-act]')) {
    node.onclick = async () => { await api('/release', { action: node.dataset.relAct, id: Number(node.dataset.id) }); await loadMeta(); render(); };
  }
  for (const node of document.querySelectorAll('[data-reply]')) {
    node.onclick = () => replyPending(node.dataset.reply);
  }
  for (const node of document.querySelectorAll('.ptab')) node.classList.toggle('on', state.drawer && node.dataset.dtab === state.dtab);
}
async function replyPending(id) {
  const input = document.querySelector('[data-reply-input="' + id + '"]');
  const option = (input && input.value ? input.value.trim() : '') || '已阅';
  await api('/message', { from: 'human', channel: 'boss', text: id + ' ' + option });
  if (input) input.value = '';
  await loadMeta(); render();
}
function pendingItems() { return (META.pending && META.pending.items) || []; }
function pendingSeenIds() {
  try { return new Set(JSON.parse(localStorage.getItem('roomSeenPending') || '[]')); } catch { return new Set(); }
}
function markPendingSeen() {
  try { localStorage.setItem('roomSeenPending', JSON.stringify(pendingItems().map((p) => String(p.id)))); } catch { /* ignore */ }
}
function maxBossId() { return MESSAGES.filter((m) => m.channel === 'boss').reduce((max, m) => Math.max(max, m.id), 0); }
function updateBadges() {
  const boss = el('badgeBoss');
  const pending = el('badgePending');
  if (boss) {
    const n = settings.notify ? MESSAGES.filter((m) => m.channel === 'boss' && m.id > seenId('boss')).length : 0;
    boss.textContent = n ? String(n) : '';
    boss.classList.toggle('show', n > 0);
  }
  if (pending) {
    const seen = pendingSeenIds();
    const n = settings.notify ? pendingItems().filter((p) => !seen.has(String(p.id))).length : 0;
    pending.textContent = n ? String(n) : '';
    pending.classList.toggle('show', n > 0);
  }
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
  for (const node of document.querySelectorAll('.ptab')) node.classList.toggle('on', state.drawer && node.dataset.dtab === state.dtab);
  el('drawer').classList.toggle('open', state.drawer);
  if (state.drawer) renderDrawer();
  updateBadges();
}
async function send() {
  const text = el('text').value.trim();
  if (!text) return;
  el('text').value = '';
  try {
    await api('/message', { from: 'human', text });
    await refreshNew();
    await loadMeta();
    render();
    el('view').scrollTop = 0;
  } catch { /* 发送失败保留原文 */ }
}
for (const tab of document.querySelectorAll('.tab')) tab.onclick = () => { state.view = tab.dataset.view; render(); };
for (const node of document.querySelectorAll('.ptab')) node.onclick = () => {
  const dtab = node.dataset.dtab;
  if (dtab === 'boss') markSeen('boss', maxBossId());
  if (dtab === 'pending') markPendingSeen();
  if (state.drawer && state.dtab === dtab) { state.drawer = false; } else { state.drawer = true; state.dtab = dtab; }
  render();
};
el('drawerBtn').onclick = () => {
  if (state.drawer && state.dtab === 'settings') state.drawer = false;
  else { state.drawer = true; state.dtab = 'settings'; }
  render();
};
el('drawerClose').onclick = () => { state.drawer = false; render(); };
el('refreshBtn').onclick = () => { loadAll().then(() => { render(); }).catch(() => {}); };
el('sendBtn').onclick = send;

// ⑤ 输入框聚焦展开到 7 行、失焦收回到 1 行；可手动拖拽
const composer = el('text');
composer.addEventListener('focus', () => { composer.style.height = '140px'; });
composer.addEventListener('blur', () => { composer.style.height = '38px'; });

// ② @ 补全：输入 @ 弹成员名，选中插入「@名字 」
const aclist = el('aclist');
let acIndex = 0;
function memberNames() {
  const names = new Set([...(META.roster.members || []).map((m) => m.name), ...(META.members || []).map((m) => m.name)]);
  return [...names].filter(Boolean);
}
function acCandidates() {
  const value = composer.value;
  const pos = composer.selectionStart;
  const before = value.slice(0, pos);
  const match = before.match(/@([^\s@]*)$/);
  if (!match) return null;
  const token = match[1];
  const list = memberNames().filter((name) => name.startsWith(token));
  return { token, start: pos - token.length - 1, end: pos, list };
}
function renderAc() {
  const data = acCandidates();
  if (!data || !data.list.length) { aclist.classList.remove('open'); return; }
  acIndex = Math.max(0, Math.min(acIndex, data.list.length - 1));
  aclist.innerHTML = data.list.map((name, i) => '<div class="ac ' + (i === acIndex ? 'sel' : '') + '" data-name="' + esc(name) + '">' + esc(name) + '</div>').join('');
  aclist.classList.add('open');
  for (const node of document.querySelectorAll('.ac')) {
    node.onmousedown = (event) => { event.preventDefault(); insertAc(node.dataset.name); };
  }
}
function insertAc(name) {
  const data = acCandidates();
  if (!data) return;
  const value = composer.value;
  const insert = '@' + name + ' ';
  const next = value.slice(0, data.start) + insert + value.slice(data.end);
  composer.value = next;
  const caret = data.start + insert.length;
  composer.setSelectionRange(caret, caret);
  composer.focus();
  aclist.classList.remove('open');
}
composer.addEventListener('input', () => { acIndex = 0; renderAc(); });
composer.addEventListener('keydown', (event) => {
  const data = acCandidates();
  if (data && data.list.length) {
    if (event.key === 'ArrowDown') { event.preventDefault(); acIndex = (acIndex + 1) % data.list.length; renderAc(); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); acIndex = (acIndex - 1 + data.list.length) % data.list.length; renderAc(); return; }
    if (event.key === 'Tab') { event.preventDefault(); insertAc(data.list[acIndex]); return; }
  }
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
});
applyTheme();
(async () => {
  try { await loadAll(); await loadMeta(); render(); } catch (error) { el('view').innerHTML = '<div class="empty">加载失败：' + esc(error.message) + '</div>'; }
  setInterval(() => { refreshNew().catch(() => {}); }, 3000);
  setInterval(() => { loadMeta().then(() => { if (state.drawer) renderDrawer(); updateBadges(); }).catch(() => {}); }, 6000);
})();
</script></body></html>`;
}
