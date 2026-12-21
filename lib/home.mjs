/**
 * team-room 0.5.1 首页：新布局（消息流 + 内置聊天 + 三 tab + 右侧抽屉）。
 * 数据：/api/views-data（实时消息）+ /api/state（任务/发布/成员/归属等元数据）；接口未改。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export let APP_VERSION = '0.0.0';
try { APP_VERSION = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')).version || '0.0.0'; } catch { /* 版本读不到不阻塞页面 */ }

/**
 * D-068 回退数据：coordination/version-comparisons.json 缺失/损坏时页面仍能显示旧样例。
 * 与 /api/versions 的 builtin 回退共用一份，避免前后端两份写死数据。
 */
export const BUILTIN_VERSIONS = [
  { id: 'I-18', title: '假绿灯口播：无出处 → 可发', v1: { label: 'v1 · 旧版（无出处）', quote: '上架预检 17 项全绿，结果照样被拒。' }, v2: { label: 'v2 · 改口后', quote: '上架预检 17 项全绿。但这 17 项只覆盖一部分——全绿不等于能上架。' } },
  { id: 'I-03', title: 'team-room 0.4.0：装包 → 只重启', v1: { label: 'v1 · install_bundle + 重启', quote: '先备份工作区，再 install_bundle npm:dsh-team-room@0.4.0。' }, v2: { label: 'v2 · 只重启（最终）', quote: '不装包，只重启。Junction 指向工作区，工作区已经是 0.4.0。' } },
  { id: 'I-16', title: '断链误报：改 ignore → 修正则', v1: { label: 'v1 · 加 ignore', quote: '把 .jsonl 那 4 条加进 ignore。' }, v2: { label: 'v2 · 修正则（最终）', quote: 'alternation 里 json 排在 jsonl 前；改成 jsonl|json 并加回归用例。' } }
];

export function renderHomePage({ token = '', version = APP_VERSION } = {}) {
  const page = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="app-version" content="${version}" />
<meta name="room-token" content="${token}" />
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
  .typerow { display:flex; align-items:center; gap:7px; padding:6px 12px; border-bottom:1px solid var(--line); background:var(--panel); flex-wrap:nowrap; overflow-x:auto; }
  .typeleft { display:flex; align-items:center; gap:7px; flex-wrap:nowrap; min-width:0; overflow:hidden; }
  .typeright { margin-left:auto; display:flex; align-items:center; gap:6px; flex-wrap:nowrap; }
  .taskq { width:110px; background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:3px 6px; font-size:12px; }
  #taskSel { max-width:220px; background:var(--panel2); color:var(--text); border:1px solid var(--line); border-radius:7px; padding:3px 5px; font-size:12px; }
  #taskToggle { display:none; }
  .typerow .lbl { color:var(--muted); font-size:12px; }
  .typechip { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:14px; padding:1px 9px; font-size:12px; cursor:pointer; }
  .typechip.on { border-color:var(--accent); color:var(--accent); background:#17233a; }
  .typechip .n { color:var(--muted); font-size:11px; margin-left:4px; }
  .chanchip { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:14px; padding:1px 9px; font-size:12px; cursor:pointer; }
  .chanchip.on { border-color:var(--accent); color:var(--accent); background:#17233a; }
  .chanchip .u { margin-left:5px; min-width:16px; height:16px; line-height:16px; border-radius:8px; background:var(--bad); color:#fff; font-size:10px; display:inline-block; text-align:center; padding:0 4px; }
  .chanchip .u.zero { display:none; }
  .conflict { background:#3a1f1f; color:var(--bad); border-bottom:1px solid var(--line); padding:5px 12px; font-size:12px; }
  .readonlybar { background:#3a2f1f; color:var(--warn); border-bottom:1px solid var(--line); padding:5px 12px; font-size:12px; }
  main { flex:1; display:grid; grid-template-columns:220px minmax(0,1fr) 250px; min-height:0; position:relative; }
  aside { background:var(--panel); padding:8px; overflow:auto; min-height:0; }
  #leftbar { border-right:1px solid var(--line); }
  #members { border-left:1px solid var(--line); }
  #channels { display:flex; flex-direction:column; gap:4px; }
  .sideh { font-size:11px; color:var(--muted); margin:8px 0 4px; font-weight:600; }
  .chan-card { position:relative; display:flex; align-items:center; gap:8px; width:100%; text-align:left; border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:8px; padding:7px 8px; cursor:pointer; font:inherit; }
  .chan-card.on { border-color:var(--accent); background:#17233a; color:var(--accent); }
  .chan-card .chaticon { width:22px; height:22px; border-radius:50%; background:var(--tagbg); display:flex; align-items:center; justify-content:center; font-size:11px; color:var(--muted); flex:0 0 auto; }
  .chan-card.on .chaticon { background:#1d4f8a; color:#fff; }
  .chan-card .chanlabel { flex:1 1 auto; font-weight:600; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .chan-card .chanmeta { color:var(--muted); font-size:11px; flex:0 0 auto; }
  .chan-card .unread { min-width:16px; height:16px; line-height:16px; border-radius:8px; background:var(--bad); color:#fff; font-size:10px; text-align:center; padding:0 4px; flex:0 0 auto; }
  .chan-card .unread.zero { display:none; }
  #members .mhead { display:flex; align-items:center; justify-content:space-between; color:var(--muted); font-size:11px; margin:0 0 6px; }
  .member { display:flex; align-items:center; gap:8px; padding:6px 5px; border-radius:7px; cursor:pointer; }
  .member:hover { background:var(--panel2); }
  .member.on { background:#17233a; color:var(--accent); }
  .member .avatar { width:26px; height:26px; border-radius:50%; background:var(--tagbg); display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700; flex:0 0 auto; }
  .member.on .avatar { background:#1d4f8a; color:#fff; }
  .member .mname { flex:1 1 auto; font-size:12.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .member .mrole { color:var(--muted); font-size:10px; flex:0 0 auto; max-width:88px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  body.members-collapsed main { grid-template-columns:220px minmax(0,1fr); }
  body.members-collapsed #members { display:none; }
  @media (max-width:900px) {
    main { grid-template-columns:52px minmax(0,1fr); }
    #members { display:none; }
    #leftbar { padding:4px; }
    .chan-card { justify-content:center; padding:7px 4px; }
    .chanlabel, .chanmeta { display:none; }
    .chan-card .unread { position:absolute; transform:translate(14px,-10px); }
    .taskq, #taskSel, .taskpick .lbl { display:none; }
    #taskToggle { display:inline-block; }
    .taskpick.open .taskq, .taskpick.open #taskSel, .taskpick.open .lbl { display:inline-block; }
  }
  aside h3 { font-size:11px; color:var(--muted); margin:10px 0 4px; font-weight:600; }
  .filter { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:3px 5px; border-radius:5px; cursor:pointer; font-size:12px; }
  .filter:hover { background:var(--panel2); } .filter.on { background:#17233a; color:var(--accent); }
  .filter .count { color:var(--muted); font-size:11px; }
.filter .nm { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.filter .note { color:var(--muted); font-size:10px; margin-left:5px; max-width:96px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:0 1 auto; }
  .center { flex:1; display:flex; flex-direction:column; min-width:0; min-height:0; }
  section.view { flex:1; overflow:auto; padding:10px 12px; min-height:0; }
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
  .canvasWrap { position:relative; width:100%; height:100%; overflow:hidden; background:var(--bg); cursor:grab; }
  .canvasWrap.dragging { cursor:grabbing; }
  .canvasWorld { position:absolute; left:0; top:0; transform-origin:0 0; }
  .cnode { position:absolute; display:flex; align-items:center; gap:6px; height:28px; box-sizing:border-box; background:var(--panel); border:1px solid var(--line); border-radius:6px; padding:0 8px 0 10px; cursor:pointer; user-select:none; }
  .cnode::before { content:''; position:absolute; left:0; top:4px; bottom:4px; width:3px; border-radius:2px; }
  .cnode.task::before { background:#5aa9ff; } .cnode.file::before { background:#4cc38a; }
  .cnode.skill::before { background:#b48ef0; } .cnode.person::before { background:#e3a341; }
  .cnode .cic { font-size:11px; opacity:.85; flex:0 0 auto; }
  .cnode .ct { flex:1 1 auto; min-width:0; font-size:12.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .cnode .cnum { flex:0 0 auto; color:var(--muted); font-size:10px; background:var(--tagbg); border-radius:8px; padding:0 5px; }
  .cnode .cd { flex:0 0 auto; color:var(--muted); font-size:10px; white-space:nowrap; }
  .cnode .cbadge { flex:0 0 auto; cursor:pointer; min-width:18px; height:16px; line-height:16px; text-align:center; border-radius:8px; background:var(--tagbg); color:var(--muted); font-size:10px; padding:0 4px; }
  .cnode .cbadge.plus { color:var(--accent); }
  .cnode.person { background:#1b2233; border-color:#3a4560; }
  .cnode.person .ct { font-size:13.5px; font-weight:700; color:#f0c674; }
  .cnode.file .ct { font-weight:500; color:#a9b2c4; }
  .cnode.skill .ct { color:#c9a7ff; }
  .canvasQ { width:180px; height:24px; border-radius:6px; border:1px solid var(--line); background:var(--panel2); color:var(--text); font-size:12px; padding:0 8px; }
  .canvasSvg { position:absolute; left:0; top:0; overflow:visible; pointer-events:none; }
  .edge.派单 { stroke:#5aa9ff; } .edge.依赖 { stroke:#e3a341; } .edge.引用 { stroke:#4cc38a; }
  .cnode .cbadge { position:absolute; right:6px; top:6px; min-width:16px; height:16px; line-height:16px; border-radius:8px; background:var(--tagbg); color:var(--muted); font-size:10px; text-align:center; padding:0 4px; }
  .cnode.sel { border-color:var(--warn); }
  .cnode.dim { opacity:.25; }
  .canvasChips { position:absolute; left:10px; top:8px; display:flex; gap:6px; z-index:3; flex-wrap:wrap; }
  .canvasSearch { position:absolute; right:10px; top:8px; z-index:3; }
  .canvasHint { position:absolute; right:10px; bottom:8px; color:var(--muted); font-size:11px; z-index:3; }
  .canvasTools { position:absolute; left:10px; bottom:8px; display:flex; gap:6px; z-index:3; }
  .canvasTools .tool { width:30px; height:26px; border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:6px; cursor:pointer; font-size:13px; }
  .canvasTools .tool.wide { width:auto; padding:0 9px; font-size:12px; }
  .canvasPath { position:absolute; left:10px; top:42px; display:flex; gap:5px; align-items:center; z-index:3; font-size:12px; color:var(--muted); }
  .canvasPath .crumb { border:1px solid var(--line); background:var(--panel2); border-radius:6px; padding:1px 7px; cursor:pointer; color:var(--text); }
  .canvasPath .crumb.cur { color:var(--accent); border-color:var(--accent); }
  .cdot { position:absolute; right:6px; bottom:5px; width:7px; height:7px; border-radius:50%; background:var(--warn); }
  .cnode.collapsed .cs::after { content:' · 已折叠'; color:var(--accent); }
  .helpMask { position:absolute; inset:0; background:rgba(0,0,0,.5); z-index:9; display:none; align-items:center; justify-content:center; }
  .helpMask.open { display:flex; }
  .helpBox { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:14px 18px; min-width:320px; }
  .helpBox h3 { margin:0 0 8px; font-size:13px; }
  .helpBox div { font-size:12px; padding:2px 0; color:var(--muted); }
  .helpBox b { color:var(--text); display:inline-block; min-width:86px; }
  .nodeDetail { position:absolute; right:10px; top:48px; width:290px; background:var(--panel); border:1px solid var(--line); border-radius:9px; padding:9px; z-index:4; display:none; }
  .nodeDetail.open { display:block; }
  .nodeDetail .row { display:flex; justify-content:space-between; gap:8px; padding:3px 0; border-bottom:1px solid var(--line); font-size:12px; }
  .nodeDetail .row span:first-child { color:var(--muted); }
  .composer button { background:#1d4f8a; color:#fff; border:0; border-radius:7px; padding:0 14px; cursor:pointer; }
  .drawer { position:absolute; top:0; right:0; bottom:0; width:420px; background:var(--panel); border-left:1px solid var(--line); display:none; flex-direction:column; z-index:5; }
  .drawer.open { display:flex; }
  .drawer .dhead { display:flex; align-items:center; gap:6px; padding:8px; border-bottom:1px solid var(--line); flex-wrap:wrap; }
  .drawer .dbody { flex:1; overflow:auto; padding:8px; }
  .dtab { border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:6px; padding:3px 8px; font-size:12px; cursor:pointer; }
  .dtab.on { border-color:var(--accent); color:var(--accent); }
  .rowitem { border-bottom:1px solid var(--line); padding:6px 4px; font-size:12px; }
  .rowitem .meta { color:var(--muted); font-size:11px; }
 .tag { font-size:10px; padding:1px 6px; border-radius:999px; background:var(--panel2); color:var(--muted); }
 .tag-orange { background:#fff3e0; color:#e06000; }
 .tag-green { background:#e6f7e6; color:#1a7f37; }
 .tag-blue { background:#e6f0ff; color:#1c5fd4; }
 .tag-red { background:#ffecec; color:#c62828; }
  .rowitem .pd-line { display:block; margin:1px 0; }
  .rowitem .pd-action { display:block; margin:3px 0; color:var(--text); font-size:12px; border-left:2px solid var(--accent); padding-left:5px; }'
  .rowitem button { margin-top:4px; border:1px solid var(--line); background:var(--panel2); color:var(--text); border-radius:5px; padding:1px 7px; font-size:11px; cursor:pointer; }
  .relgroup { border-bottom:1px solid var(--line); }
  .relhead { display:flex; gap:6px; align-items:center; padding:6px 4px; cursor:pointer; font-size:12px; }
  .relhead .arrow { color:var(--muted); font-size:10px; width:10px; }
  .relver { padding:5px 4px 5px 18px; border-top:1px dashed var(--line); cursor:pointer; font-size:12px; }
  .relver.on { background:#17233a; }
  .relchanges { color:var(--muted); font-size:11px; }
  .reldetail { margin:4px 0 8px 14px; padding:6px 8px; border-left:2px solid var(--accent); background:var(--panel2); font-size:12px; }
  .schedbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:4px 2px 6px; }
  .schedbar a { color:var(--accent); text-decoration:none; font-size:12px; }
  .schedfilters { display:flex; gap:4px; flex-wrap:wrap; margin:4px 0 6px; }
  .schedf { background:transparent; color:var(--muted); border:1px solid var(--line); border-radius:6px; padding:2px 8px; font-size:12px; cursor:pointer; }
  .schedf.on { color:var(--accent); border-color:var(--accent); background:#17233a; }
  .sched-src { display:inline-block; font-size:10px; padding:0 4px; border-radius:4px; border:1px solid var(--line); margin-right:4px; }
  .sched-src.dsh { color:#9cc7ff; border-color:#3b5b86; }
  .sched-src.wb { color:#9fe0b5; border-color:#3d6b50; }
  .scheditem > summary { cursor:pointer; list-style:none; padding:4px 2px; }
  .scheditem > summary::-webkit-details-marker { display:none; }
  .scheditem[open] > summary { color:var(--accent); }
  .sched-body { padding:4px 8px 6px 12px; border-left:2px solid var(--line); margin:2px 0 6px; }
  .sched-body pre { white-space:pre-wrap; word-break:break-word; margin:4px 0 0; font:11px/1.45 Consolas,"Microsoft YaHei",monospace; max-height:260px; overflow:auto; background:var(--panel2); padding:6px; border-radius:5px; }
  .schedrule { font-size:10px; color:var(--muted); white-space:pre-wrap; word-break:break-all; }
  .sched-empty { color:var(--muted); padding:6px 2px; font-size:12px; }
  .sched-ended { margin-top:8px; }
  .sched-ended > summary { cursor:pointer; color:var(--muted); font-size:12px; padding:4px 2px; }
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
    <button class="ptab" data-dtab="schedules">定时任务</button>
    <button class="ptab" data-dtab="releases">发布</button>
    <button class="ptab" data-dtab="members">成员</button>
    <button class="ptab" data-dtab="ownership">归属</button>
    <button class="ptab" data-dtab="pending">待拍板<span class="badge-dot" id="badgePending"></span></button>
    <button class="ptab" data-dtab="activity">活动</button>
  </div>
  <button class="ptab" data-dtab="chat" id="chatTab" style="display:none">聊天</button>
  <div class="tabs">
    <button class="tab active" data-view="timeline">时间线</button>
    <select id="timeRange"></select>
    <button class="tab" data-view="topics">话题合并</button>
    <button class="tab" data-view="versions">版本对比</button>
    <button class="tab" data-view="canvas">画布</button>
    <input class="canvasQ" id="searchQ" placeholder="搜全历史…" style="width:160px" />
    <button class="iconbtn" id="searchBtn">搜</button>
    <button class="iconbtn" id="membersBtn">成员</button>
    <button class="iconbtn" id="drawerBtn">⚙ 设置</button>
  </div>
</header>
<div class="typerow" id="typeRow"></div>
<div class="conflict" id="conflictBar" style="display:none"></div>
<div class="readonlybar" id="readonlyBar" style="display:none"></div>
<main>
  <aside id="leftbar">
    <div id="channels"></div>
  </aside>
  <div class="center">
    <section class="view" id="view"></section>
    <div class="canvasWrap" id="canvasWrap" style="display:none">
      <div class="canvasChips" id="canvasChips"></div>
      <div class="canvasSearch"><input class="canvasQ" id="canvasQ" placeholder="搜 人名/任务/文件…" /></div>
      <div class="canvasPath" id="canvasPath"></div>
      <div class="canvasWorld" id="canvasWorld"></div>
      <div class="nodeDetail" id="nodeDetail"></div>
      <div class="canvasHint">滚轮缩放 · 拖拽平移 · 单击看详情 · 双击展开/折叠 · 右上搜索</div>
      <div class="canvasTools"><button class="tool" data-zoom="in" title="放大">＋</button><button class="tool" data-zoom="out" title="缩小">－</button><button class="tool wide" data-zoom="fit" title="适配视图">适配</button></div>
      <div class="helpMask" id="helpMask"><div class="helpBox"><h3>画布快捷键</h3><div><b>Tab</b>展开全部（Shift+Tab 收起全部）</div><div><b>方向键</b>在节点间切换</div><div><b>Shift+1</b>回到画布正中</div><div><b>?</b>显示 / 关闭本表</div><div><b>Esc</b>逐层退回</div><div><b>双击</b>展开 / 折叠</div><div><b>搜索</b>右上角，输「I-24」直接定位</div><div><b>视图</b>「按人看 / 按问题看」切换</div></div></div>
    </div>
    <div class="composer">
      <textarea id="text" rows="1" placeholder="说点什么…（@ 补全，Enter 发送，Shift+Enter 换行）"></textarea>
      <button id="sendBtn">发送</button>
      <div class="aclist" id="aclist"></div>
    </div>
  </div>
  <aside id="members"></aside>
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
const ROOM_TOKEN = (document.querySelector('meta[name="room-token"]') || {}).content || '';
const ROOM_HEADERS = ROOM_TOKEN ? { 'x-room-token': ROOM_TOKEN } : {};
const roomFetch = (url, options = {}) => fetch(url, { ...options, headers: { ...(options.headers || {}), ...ROOM_HEADERS } });
// 版本戳：URL 没带 v 就补上当前版本，换版本即是新 URL，浏览器不会吃旧缓存
try {
  const version = document.querySelector('meta[name="app-version"]').content;
  if (!/[?&]v=/.test(window.location.search)) {
    const url = new URL(window.location.href);
    url.searchParams.set('v', version);
    window.history.replaceState(null, '', url);
  }
} catch { /* ignore */ }
const BUILTIN_VERSIONS = ${JSON.stringify(BUILTIN_VERSIONS).replace(/</g, '\\u003c')};
let VERSIONS = BUILTIN_VERSIONS;
let versionsLoaded = false;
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
function latestMessageId() { return MESSAGES.reduce((max, m) => Math.max(max, m.id), 0); }
function clearLocalSeen() { const latest = latestMessageId(); META.seen = { ...(META.seen || {}), human: latest }; markSeen('boss', maxBossId()); }
async function markServerSeen(name) {
  try {
    const data = await api('/seen', { name });
    if (data && data.seen) META.seen = { ...(META.seen || {}), [name]: Number(data.seen) };
  } catch { /* ignore */ }
}
let MESSAGES = [];
let META = { tasks: [], releases: [], members: [], roster: { members: [] }, ownership: [], pending: { items: [] }, activities: [], conflicts: [], seen: {} };
let PENDING = null;
let RELEASE_HISTORY = { packages: [] };
let releaseHistoryLoaded = false;
let SCHEDULES = null;
const CANON_CHANNELS = [['team', '全体'], ['dsh', '内勤'], ['wb', '外协'], ['boss', '老板']];
const state = { view: (() => { try { const view = new URL(window.location.href).searchParams.get('view'); return ['timeline', 'topics', 'versions', 'canvas'].includes(view) ? view : 'timeline'; } catch { return 'timeline'; } })(), channel: 'team', person: null, type: null, task: null, taskQ: '', search: '', searchRows: [], hasMoreArchive: true, range: 'today', open: new Set(), dtab: 'tasks', relOpen: new Set(), relSel: null, loadingEarlier: false, schedFilter: 'all', schedOpen: new Set() };
const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toLocal = (iso) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const fmt = (iso) => (iso ? toLocal(iso) : '');
const fmtSched = (value) => { if (!value) return ''; const t = Date.parse(value); return Number.isFinite(t) ? fmt(value) : String(value); };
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
// 编号 → 一句话备注（老板 2026-12-05：面板只显示编号看不懂）
const TASK_NOTES = {
  'I-01': '评论首问', 'I-02': '6片分区待补', 'I-03': '0.4.0重启验证', 'I-04': '卡1.7.0发版',
  'I-05': 'gate 0.2.0', 'I-06': '选题体检', 'I-07': '三个专用技能', 'I-08': '卡片三字段',
  'I-09': '主色复核', 'I-10': '笔记未实现11项', 'I-11': '卡牌编号全量', 'I-12': '7术语核源',
  'I-13': '社区卡牌合并', 'I-14': '日报闭环节', 'I-15': '库存3部', 'I-16': 'CI全红噪音',
  'I-17': '市场PR卡gate', 'I-18': '技能写入提权', 'I-19': '回复脚本合并', 'I-20': '空号',
  'I-21': 'mention多前缀', 'I-22': '0.5.3 npm误报', 'I-23': '来源补录', 'I-24': '图文/画布(撞号)',
  'I-25': '新技能14天宽限', 'I-26': '139观察期方案', 'I-27': '两封陌生来信', 'I-28': '3新片分区待补',
  '#20923': '市场PR卡gate', '#2612': 'AI-BANK记账', '#2625': '发版请求单',
  '#2687': '老板:日报没补', '#2229': '消息号(事故引用)'
};
function normalize(raw) {
  return raw.map((m) => {
    const text = String(m.text ?? '').replace(/\\s+/g, ' ').trim();
    return { id: m.id, at: toLocal(m.at), from: m.from === 'human' ? '老板' : m.from, channel: m.channel, type: classify(text), task: extractTask(text), text, files: m.files || [] };
  });
}
async function api(path, body) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const res = await roomFetch(API_BASE + path, options);
  return res.json();
}
async function loadAll() {
  let all = [];
  let before = 0;
  for (let page = 0; page < 10; page += 1) {
    const res = await roomFetch(API_BASE + '/views-data?limit=500' + (before ? '&before=' + before : ''));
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
      seen: data.seen || {},
    };
    const readonlyBar = el('readonlyBar');
    if (readonlyBar) {
      if (data.readOnly) {
        readonlyBar.style.display = '';
        readonlyBar.textContent = '只读模式：另一个协作室实例（pid ' + ((data.lockHolder && data.lockHolder.pid) || '?') + '）正在写；本实例不接收写入。';
      } else {
        readonlyBar.style.display = 'none';
      }
    }
  } catch { /* 元数据失败不影响消息流 */ }
}
async function loadVersions() {
  try {
    const data = await api('/versions');
    if (Array.isArray(data.items) && data.items.length) VERSIONS = data.items;
  } catch { /* 读不到就保留内置 3 条，不阻塞页面 */ }
  versionsLoaded = true;
}
async function loadReleaseHistory() {
  try {
    const data = await api('/release-history');
    if (Array.isArray(data.packages)) RELEASE_HISTORY = data;
  } catch { /* API 不通保留空数据，发布页回退平铺列表 */ }
  releaseHistoryLoaded = true;
}
async function loadSchedules() {
  try {
    const res = await roomFetch(API_BASE + '/schedules');
    if (res.status === 403) { SCHEDULES = { forbidden: true }; return SCHEDULES; }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    SCHEDULES = await res.json();
  } catch (error) {
    if (!SCHEDULES) SCHEDULES = { error: String((error && error.message) || error) };
  }
  return SCHEDULES;
}
async function refreshNew() {
  try {
    const data = await (await roomFetch(API_BASE + '/views-data?limit=200')).json();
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
    if (m.channel !== state.channel) return false;
    if (state.person && m.from !== state.person) return false;
    if (state.type && m.type !== state.type) return false;
    if (state.task && m.task !== state.task) return false;
    if (!inRange(m)) return false;
    return true;
  }).sort((a, b) => b.id - a.id);
}
const EXTERNAL_MEMBERS = ['阿策', '小开', '阿枢'];
const CHANNEL_ICONS = { team: '👥', dsh: '🏠', wb: '🤝', boss: '👑' };
function channelMembers(channel) {
  const roster = ((META.roster && META.roster.members) || []).filter((m) => m && m.name);
  const internal = roster.filter((m) => !EXTERNAL_MEMBERS.includes(m.name));
  if (channel === 'boss') return [{ name: '老板', role: '老板' }];
  if (channel === 'wb') return roster.filter((m) => EXTERNAL_MEMBERS.includes(m.name));
  if (channel === 'dsh') return internal;
  return [{ name: '老板', role: '老板' }, ...roster];
}
function renderMembers() {
  const list = channelMembers(state.channel);
  el('members').innerHTML = '<div class="mhead"><span>群成员</span><span>' + list.length + ' 人</span></div>' + list.map((m) => {
    const name = String(m.name);
    const role = String(m.role || '');
    return '<div class="member ' + (state.person === name ? 'on' : '') + '" data-member="' + esc(name) + '" title="' + esc(role || name) + '"><span class="avatar">' + esc(name.slice(0, 1)) + '</span><span class="mname">' + esc(name) + '</span><span class="mrole">' + esc(role) + '</span></div>';
  }).join('');
  for (const node of document.querySelectorAll('.member')) node.onclick = () => {
    const name = node.dataset.member;
    state.person = state.person === name ? null : name;
    render();
  };
}
function renderChannelRow() {
  const seenHuman = Number((META.seen && META.seen.human) || 0);
  const counts = new Map(CANON_CHANNELS.map(([key]) => [key, 0]));
  const unread = new Map(CANON_CHANNELS.map(([key]) => [key, 0]));
  for (const m of MESSAGES) {
    const ch = CANON_CHANNELS.some(([key]) => key === m.channel) ? m.channel : 'team';
    counts.set(ch, (counts.get(ch) || 0) + 1);
    if (m.id > seenHuman && m.from !== '老板') unread.set(ch, (unread.get(ch) || 0) + 1);
  }
  el('channels').innerHTML = '<h3 class="sideh">频道</h3>' + CANON_CHANNELS.map(([key, label]) =>
    '<button class="chan-card ' + (state.channel === key ? 'on' : '') + '" data-channel="' + key + '"><span class="chaticon">' + (CHANNEL_ICONS[key] || '#') + '</span><span class="chanlabel">' + label + '</span><span class="chanmeta">' + counts.get(key) + '</span><span class="unread ' + (unread.get(key) ? '' : 'zero') + '">' + unread.get(key) + '</span></button>').join('');
  for (const node of document.querySelectorAll('.chan-card')) node.onclick = () => {
    state.channel = node.dataset.channel || 'team';
    state.person = null;
    clearLocalSeen();
    render();
    markServerSeen('human').then(() => { renderChannelRow(); renderMembers(); updateBadges(); }).catch(() => {});
  };
}
function counts(items, key) {
  const map = new Map();
  for (const item of items) map.set(item[key], (map.get(item[key]) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}
function personRole(name) {
  const hit = (META.roster.members || []).find((m) => m.name === name);
  return hit && hit.role ? String(hit.role) : '';
}
function filterNote(key, value) {
  if (key === 'task') return value === '其他' ? '消息里没写编号' : (TASK_NOTES[value] || '');
  if (key === 'person') return personRole(value);
  return '';
}
function renderFilters() {
  const items = counts(MESSAGES, 'task').slice(0, 20);
  if (!items.length) { el('filters').innerHTML = ''; return; }
  el('filters').innerHTML = '<h3 class="sideh">任务</h3>' + items.map(([value, n]) => {
    const note = filterNote('task', value);
    const shown = value === '其他' ? '未标任务' : String(value);
    return '<div class="filter ' + (state.task === value ? 'on' : '') + '" data-key="task" data-value="' + esc(value) + '"><span class="nm">' + esc(shown) + '</span>' + (note ? '<span class="note">' + esc(note) + '</span>' : '') + '<span class="count">' + n + '</span></div>';
  }).join('');
  for (const node of document.querySelectorAll('.filter')) node.onclick = () => { const key = node.dataset.key; state[key] = state[key] === node.dataset.value ? null : node.dataset.value; render(); };
}
function renderTypeRow() {
  const items = counts(MESSAGES, 'type');
  const taskItems = counts(MESSAGES, 'task').slice(0, 100);
  const taskLabel = (value) => value === '其他' ? '未标任务' : (value + (TASK_NOTES[value] ? ' · ' + TASK_NOTES[value] : ''));
  el('typeRow').innerHTML = '<div class="typeleft"><span class="lbl">类型</span>' + items.map(([type, n]) =>
    '<button class="typechip ' + (state.type === type ? 'on' : '') + '" data-type="' + esc(type) + '">' + esc(type) + '<span class="n">' + n + '</span></button>').join('') +
    '<button class="typechip ' + (state.type === null ? 'on' : '') + '" data-type="">全部<span class="n">' + MESSAGES.length + '</span></button></div>' +
    '<div class="typeright taskpick" id="taskPick"><button class="iconbtn" id="taskToggle" title="任务筛选">📋</button><span class="lbl">任务</span>' +
    '<input id="taskQ" class="taskq" placeholder="搜任务…" value="' + esc(state.taskQ || '') + '" />' +
    '<select id="taskSel">' + '<option value="">全部任务</option>' + taskItems.map(([value]) => '<option value="' + esc(value) + '" ' + (state.task === value ? 'selected' : '') + '>' + esc(taskLabel(value)) + '</option>').join('') + '</select></div>';
  for (const node of document.querySelectorAll('.typechip')) node.onclick = () => { state.type = node.dataset.type || null; render(); };
  const q = el('taskQ');
  const sel = el('taskSel');
  const fillTaskSelect = () => {
    const needle = String(state.taskQ || '').trim().toLowerCase();
    const rows = taskItems.filter(([value]) => !needle || taskLabel(value).toLowerCase().includes(needle));
    sel.innerHTML = '<option value="">全部任务</option>' + rows.map(([value]) => '<option value="' + esc(value) + '" ' + (state.task === value ? 'selected' : '') + '>' + esc(taskLabel(value)) + '</option>').join('');
  };
  if (q) q.oninput = () => { state.taskQ = q.value; fillTaskSelect(); };
  if (sel) sel.onchange = () => { state.task = sel.value || null; render(); };
  const pick = el('taskPick');
  const toggle = el('taskToggle');
  if (toggle) toggle.onclick = () => { pick.classList.toggle('open'); };
  const labels = { today: '今天', d3: '3 天', d7: '7 天', all: '全部' };
  const rangeSel = el('timeRange');
  rangeSel.innerHTML = Object.keys(labels).map((key) => {
    const saved = state.range; state.range = key;
    const n = MESSAGES.filter(inRange).length; state.range = saved;
    return '<option value="' + key + '" ' + (state.range === key ? 'selected' : '') + '>' + labels[key] + '（' + n + ' 条）</option>';
  }).join('');
  rangeSel.onchange = () => { state.range = rangeSel.value; render(); };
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
  const out = [];
  out.push('<div style="text-align:center;margin:6px 0">' + (state.hasMoreArchive
    ? '<button class="iconbtn" id="loadEarlier">加载更早（存档）</button>'
    : '<span class="meta">没有更多了</span>') + '</div>');
  if (!rows.length) { out.push('<div class="empty">没有匹配的消息</div>'); return out.join(''); }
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
function renderSearchResults() {
  const rows = state.searchRows || [];
  const head = '<div class="datehead">搜索「' + esc(state.search) + '」· ' + rows.length + ' 条 <button class="iconbtn" id="searchClear">清除</button></div>';
  if (!rows.length) return head + '<div class="empty">没有匹配消息</div>';
  return head + rows.map((m) => '<div class="msg"><div class="top"><span class="who">' + esc(m.from) + '</span><span class="time">' + esc(fmt(m.at)) + '</span><span class="badge">' + (m.source === 'archive' ? '存档' : '在线') + '</span></div><div class="body">' + esc(m.text) + '</div></div>').join('');
}
async function loadEarlier() {
  if (state.loadingEarlier) return;
  const ids = MESSAGES.map((m) => Number(m.id));
  const oldest = ids.length ? Math.min(...ids) : 0;
  if (!oldest) { state.hasMoreArchive = false; render(); return; }
  state.loadingEarlier = true;
  try {
    const data = await api('/messages?before=' + oldest + '&limit=50&channel=' + encodeURIComponent(state.channel));
    const batch = normalize(Array.isArray(data.messages) ? data.messages : []);
    if (!batch.length) { state.hasMoreArchive = false; state.range = 'all'; render(); return; }
    const byId = new Map(MESSAGES.map((m) => [m.id, m]));
    for (const m of batch) byId.set(m.id, m);
    MESSAGES = [...byId.values()].sort((a, b) => b.id - a.id);
    state.hasMoreArchive = Boolean(data.hasMore);
    // 关键：旧消息多半不在「今天」窗口内；拉到存档后自动切「全部」，
    // 否则 render() 仍按 today 过滤，看起来像「点了没反应」。
    state.range = 'all';
    render();
  } catch { /* 保留当前列表，下次再试 */ } finally { state.loadingEarlier = false; }
}
async function runSearch() {
  const q = String(el('searchQ').value || '').trim();
  if (!q) { state.search = ''; state.searchRows = []; render(); return; }
  try {
    const data = await api('/search?q=' + encodeURIComponent(q) + '&limit=20');
    state.search = q;
    state.searchRows = Array.isArray(data.items) ? data.items : [];
    render();
  } catch { /* ignore */ }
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
function renderVersions() {
  const list = Array.isArray(VERSIONS) ? VERSIONS : [];
  const html = list.map((p) => {
    const v1 = p.v1 || {};
    const v2 = p.v2 || {};
    const id = p.id ?? p.task ?? '';
    const pkg = releasePackageForCompare(id);
    return '<div class="card" data-version="' + esc(id) + '" style="margin-bottom:8px"><h4>' + esc(id) + ' · ' + esc(p.title || '') + (p.date ? ' <span class="meta">' + esc(p.date) + '</span>' : '') + '</h4><div class="pair"><div class="card v1"><h4>' + esc(v1.label || '') + '</h4><div>「' + esc(v1.quote || '') + '」</div></div><div class="card v2"><h4>' + esc(v2.label || '') + '</h4><div>「' + esc(v2.quote || '') + '」</div></div></div>' + (pkg ? '<button data-goto-pkg="' + esc(pkg) + '">查看该包版本历史</button>' : '') + '</div>';
  }).join('');
  return html || '<div class="empty">当前没有可对比的版本</div>';
}
const CANVAS_SKILLS = ['dsh-doc', 'read-asar-file', 'write-procedure-card', 'bilibili-upload', 'office', 'cnt-comment-reply', 'publish-release', 'qqmail', 'team-coordination', 'cordis-plugin-development'];
const canvas = { zoom: 1, x: 20, y: 20, type: null, only: null, path: [], collapsed: new Set(), help: false, order: [], selected: null, nodes: [], edges: [], byId: new Map(), children: new Map(), roots: [], q: '', built: false, mode: 'A' };
const CANVAS_COLS = [0, 300, 660, 980];
const CANVAS_ROW = 30;
const CANVAS_ICON = { person: '👤', task: '📋', file: '📄', skill: '⚙' };

function buildGraph() {
  const people = (META.roster.members || []).map((m) => m.name).filter(Boolean);
  for (const m of META.members || []) if (m.name && !people.includes(m.name)) people.push(m.name);
  const tasks = META.tasks || [];
  const byId = new Map();
  const children = new Map();
  const mk = (id, kind, title, date, extra) => {
    const node = Object.assign({ id, kind, title, date: date || '', parent: null, depth: 0, x: 0, y: 0, w: 250, h: 28, meta: {}, badge: '' }, extra || {});
    byId.set(id, node);
    return node;
  };
  const link = (pid, cid) => {
    if (!children.has(pid)) children.set(pid, []);
    children.get(pid).push(cid);
    const child = byId.get(cid);
    if (child) child.parent = pid;
  };

  const files = new Map();
  for (const m of MESSAGES) {
    for (const f of m.files || []) {
      if (!/\\.(md|mp4)$/.test(f.rel)) continue;
      if (!/^(coordination|video)\\//.test(f.rel)) continue;
      const it = files.get(f.rel) || { rel: f.rel, count: 0, last: '', note: '' };
      it.count += 1;
      if (!it.note && m.text) it.note = String(m.text).replace(/\\s+/g, ' ').slice(0, 90);
      if (m.at > it.last) it.last = m.at;
      files.set(f.rel, it);
    }
  }
  // 文件挂给：能对上任务编号就挂任务，否则挂发消息的人（每人一棵子树）
  const taskIds = new Set(tasks.map((t) => String(t.id)));
  const fileParent = new Map();
  for (const m of MESSAGES) {
    const own = (m.files || []).filter((f) => files.has(f.rel));
    if (!own.length) continue;
    const ids = [...String(m.text || '').matchAll(/I-(\d+)|#(\d{3,})/g)].map((h) => h[1] || h[2]).filter((id) => taskIds.has(id));
    for (const f of own) {
      const prev = fileParent.get(f.rel) || '';
      const want = ids.length ? 'task:' + ids[0] : (people.includes(m.from) ? 'person:' + m.from : '');
      if (!want) continue;
      if (!prev || (prev.indexOf('person:') === 0 && want.indexOf('task:') === 0)) fileParent.set(f.rel, want);
    }
  }
  const orderedTasks = [...tasks].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  if (canvas.mode === 'B') {
    // 树 B：I-xx 问题卡 → 负责人 → 证据文件
    const filesByTask = new Map();
    for (const [rel, pid] of fileParent) {
      if (pid.indexOf('task:') !== 0) continue;
      if (!filesByTask.has(pid)) filesByTask.set(pid, []);
      filesByTask.get(pid).push(rel);
    }
    for (const t of orderedTasks) {
      const nid = 'task:' + t.id;
      const owner = t.assignedTo || t.owner || '未指派';
      mk(nid, 'task', (t.pkg ? t.pkg + ' ' : '') + '#' + t.id, fmt(t.updatedAt), {
        w: 250,
        meta: { owner, status: t.status, criteria: t.goal || '', at: fmt(t.updatedAt), note: t.goal || '' },
      });
      const pid = 'powner:' + t.id;
      mk(pid, 'person', owner, '', { w: 190, role: '负责人' });
      link(nid, pid);
      for (const rel of filesByTask.get(nid) || []) {
        const info = files.get(rel);
        const fid = 'file:' + t.id + ':' + rel;
        mk(fid, 'file', rel.split('/').pop(), info ? info.last : '', { w: 250, meta: { at: info ? info.last : '', note: info ? info.note : '', evidence: rel }, badge: String(info ? info.count : 1) });
        link(pid, fid);
      }
    }
  } else {
    for (const name of people) {
      const member = (META.roster.members || []).find((m) => m.name === name) || {};
      mk('person:' + name, 'person', name, '', { w: 190, role: member.role || '' });
    }
    const orphanTasks = tasks.filter((t) => {
      const owner = t.assignedTo || t.owner || '';
      return !owner || !people.includes(owner);
    });
    if (orphanTasks.length) mk('person:未指派', 'person', '未指派', '', { w: 190, role: '没人接的任务' });
    for (const t of orderedTasks) {
      const owner = t.assignedTo || t.owner || '';
      const pid = 'person:' + (people.includes(owner) ? owner : '未指派');
      const nid = 'task:' + t.id;
      mk(nid, 'task', (t.pkg ? t.pkg + ' ' : '') + '#' + t.id, fmt(t.updatedAt), {
        w: 250,
        meta: { owner: owner || '未指派', status: t.status, criteria: t.goal || '', at: fmt(t.updatedAt), note: t.goal || '' },
      });
      link(pid, nid);
    }
    for (const [rel, pid] of fileParent) {
      if (!byId.has(pid)) continue;
      const info = files.get(rel);
      const fid = 'file:' + rel;
      mk(fid, 'file', rel.split('/').pop(), info ? info.last : '', { w: 250, meta: { at: info ? info.last : '', note: info ? info.note : '', evidence: rel }, badge: String(info ? info.count : 1) });
      link(pid, fid);
    }
  }

  mk('skillroot', 'skill', '技能库', '', { w: 190, meta: { note: '随包发布的技能' } });
  for (const name of CANVAS_SKILLS) {
    mk('skill:' + name, 'skill', name, '', { w: 190 });
    link('skillroot', 'skill:' + name);
  }

  const roots = [...byId.values()].filter((n) => !n.parent);
  const setDepth = (node, depth) => {
    node.depth = depth;
    for (const cid of children.get(node.id) || []) {
      const child = byId.get(cid);
      if (child) setDepth(child, depth + 1);
    }
  };
  for (const root of roots) setDepth(root, 0);

  canvas.nodes = [...byId.values()];
  canvas.byId = byId;
  canvas.children = children;
  canvas.roots = roots;
  canvas.edges = [];
  for (const [pid, list] of children) for (const cid of list) canvas.edges.push({ from: pid, to: cid, kind: byId.get(cid) && byId.get(cid).kind === 'file' ? '引用' : '派单' });
}

function computeVisible() {
  const byId = canvas.byId;
  const vis = new Set();
  const query = String(canvas.q || '').trim().toLowerCase();
  const addParents = (id) => {
    let node = byId.get(id);
    while (node && node.parent) { vis.add(node.parent); node = byId.get(node.parent); }
  };
  if (query) {
    for (const node of canvas.nodes) {
      const hay = [node.title, node.role || '', (node.meta && node.meta.note) || '', (node.meta && node.meta.evidence) || ''].join(' ').toLowerCase();
      if (hay.indexOf(query) >= 0) { vis.add(node.id); addParents(node.id); }
    }
    return vis;
  }
  for (const node of canvas.nodes) {
    let ok = true;
    let parentId = node.parent;
    while (parentId) {
      if (canvas.collapsed.has(parentId)) { ok = false; break; }
      const parent = byId.get(parentId);
      parentId = parent ? parent.parent : null;
    }
    if (ok) vis.add(node.id);
  }
  return vis;
}

function layoutTree(vis) {
  const byId = canvas.byId;
  let cursor = 0;
  const place = (id) => {
    const node = byId.get(id);
    if (!node) return null;
    const kids = (canvas.children.get(id) || []).filter((cid) => vis.has(cid));
    node.x = CANVAS_COLS[Math.min(node.depth, CANVAS_COLS.length - 1)];
    node.w = node.w || 250;
    node.h = 28;
    if (!kids.length) { node.y = cursor; cursor += CANVAS_ROW; return node; }
    const placed = kids.map((cid) => place(cid)).filter(Boolean);
    if (!placed.length) { node.y = cursor; cursor += CANVAS_ROW; return node; }
    node.y = (placed[0].y + placed[placed.length - 1].y) / 2;
    return node;
  };
  for (const root of canvas.nodes) { if (!vis.has(root.id)) continue; if (root.parent && vis.has(root.parent)) continue; place(root.id); }
}

function renderCanvas() {
  const version = MESSAGES.length + ':' + ((META.tasks || []).length) + ':' + ((META.roster.members || []).length);
  if (version !== canvas.dataVersion) { canvas.dataVersion = version; canvas.nodes = []; }
  if (!canvas.nodes.length) buildGraph();
  if (!canvas.userTouched) {
    canvas.collapsed = new Set();
    for (const node of canvas.nodes) if ((canvas.children.get(node.id) || []).length) canvas.collapsed.add(node.id);
  }
  if (!canvas.nodes.length) {
    el('canvasChips').innerHTML = '';
    el('canvasPath').innerHTML = '';
    el('canvasWorld').innerHTML = '<div class="empty" style="position:absolute;left:24px;top:80px">暂无画布数据：任务/文件/技能/人都没有加载到（检查 /api/state 或稍后刷新）</div>';
    el('canvasWrap').style.display = 'block';
    el('view').style.display = 'none';
    return;
  }
  const wrap = el('canvasWrap');
  const world = el('canvasWorld');
  const vis = computeVisible();
  if (canvas.type) for (const id of [...vis]) { const node = canvas.byId.get(id); if (node && node.kind !== canvas.type) vis.delete(id); }
  layoutTree(vis);
  world.style.transform = 'translate(' + canvas.x + 'px,' + canvas.y + 'px) scale(' + canvas.zoom + ')';

  const kinds = { task: '任务', file: '文件', skill: '技能', person: '人' };
  const counts = {};
  for (const node of canvas.nodes) counts[node.kind] = (counts[node.kind] || 0) + 1;
  el('canvasChips').innerHTML = '<button class="typechip ' + (canvas.type === null ? 'on' : '') + '" data-ctype="">全部<span class="n">' + canvas.nodes.length + '</span></button>' +
    ['person', 'task', 'file', 'skill'].map((kind) => '<button class="typechip ' + (canvas.type === kind ? 'on' : '') + '" data-ctype="' + kind + '">' + kinds[kind] + '<span class="n">' + (counts[kind] || 0) + '</span></button>').join('') +
    '<button class="typechip" data-all="open">展开全部</button><button class="typechip" data-all="close">收起全部</button>' +
    '<button class="typechip" data-mode="' + (canvas.mode === 'A' ? 'B' : 'A') + '">' + (canvas.mode === 'A' ? '按问题看' : '按人看') + '</button>';

  const visible = canvas.nodes.filter((node) => vis.has(node.id)).sort((a, b) => (a.x - b.x) || (a.y - b.y));
  canvas.order = visible.map((node) => node.id);
  const visibleIds = new Set(canvas.order);
  const byId = canvas.byId;
  let maxX = 800; let maxY = 600;
  for (const node of visible) { maxX = Math.max(maxX, node.x + node.w); maxY = Math.max(maxY, node.y + node.h); }
  if (!canvas._centered) {
    canvas._centered = true;
    const box = wrap.getBoundingClientRect();
    const vh = box.height || 600;
    canvas.zoom = Math.max(0.55, Math.min(1, (vh - 70) / Math.max(480, maxY + 40)));
    canvas.x = 40;
    canvas.y = 40;
  }
  world.style.transform = 'translate(' + canvas.x + 'px,' + canvas.y + 'px) scale(' + canvas.zoom + ')';
  const colorOf = { 派单: '#5aa9ff', 引用: '#4cc38a', 依赖: '#e3a341' };
  const lines = canvas.edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to)).map((e) => {
    const a = byId.get(e.from); const b = byId.get(e.to);
    const x1 = a.x + a.w; const y1 = a.y + a.h / 2;
    const x2 = b.x; const y2 = b.y + b.h / 2;
    const mid = (x1 + x2) / 2;
    const kind = e.kind;
    return '<path class="edge" d="M' + x1 + ',' + y1 + ' C' + mid + ',' + y1 + ' ' + mid + ',' + y2 + ' ' + x2 + ',' + y2 + '" fill="none" stroke="' + colorOf[kind] + '" stroke-width="1.1" stroke-opacity=".45" marker-end="url(#arrow-' + kind + ')" />';
  }).join('');
  const defs = ['派单', '引用', '依赖'].map((kind) => '<marker id="arrow-' + kind + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="' + colorOf[kind] + '" fill-opacity=".7" /></marker>').join('');
  world.innerHTML = '<svg class="canvasSvg" width="' + (maxX + 120) + '" height="' + (maxY + 80) + '"><defs>' + defs + '</defs>' + lines + '</svg>' + visible.map((node) => {
    const kidCount = (canvas.children.get(node.id) || []).filter((cid) => byId.has(cid)).length;
    const collapsed = canvas.collapsed.has(node.id);
    const kids = kidCount ? '<span class="cbadge' + (collapsed ? ' plus' : '') + '" data-toggle="' + esc(node.id) + '" title="展开 / 折叠">' + (collapsed ? '+' + kidCount : '−') + '</span>' : '';
    return '<div class="cnode ' + esc(node.kind) + (canvas.selected === node.id ? ' sel' : '') + '" data-nid="' + esc(node.id) + '" style="left:' + Math.round(node.x) + 'px;top:' + Math.round(node.y) + 'px;width:' + node.w + 'px">' +
      '<span class="cic">' + (CANVAS_ICON[node.kind] || '·') + '</span>' +
      '<span class="ct">' + esc(node.title) + '</span>' +
      (node.badge ? '<span class="cnum">' + esc(node.badge) + '</span>' : '') +
      '<span class="cd">' + esc(node.date || '') + '</span>' +
      kids + '</div>';
  }).join('');

  el('canvasPath').innerHTML = '<span>共 ' + visible.length + ' 个节点 · 双击 = 展开/折叠 · 单击 = 详情</span>';
  for (const chip of document.querySelectorAll('#canvasChips [data-ctype]')) {
    chip.onclick = () => { canvas.type = chip.dataset.ctype || null; renderCanvas(); };
  }
  for (const btn of document.querySelectorAll('#canvasChips [data-all]')) {
    btn.onclick = () => {
      canvas.userTouched = true;
      if (btn.dataset.all === 'open') canvas.collapsed.clear();
      else for (const node of canvas.nodes) if ((canvas.children.get(node.id) || []).length) canvas.collapsed.add(node.id);
      renderCanvas();
    };
  }
  for (const btn of document.querySelectorAll('#canvasChips [data-mode]')) {
    btn.onclick = () => {
      canvas.mode = btn.dataset.mode;
      canvas.nodes = []; canvas.built = false; canvas.collapsed.clear(); canvas.userTouched = false; canvas.selected = null;
      renderCanvas();
    };
  }
  for (const node of document.querySelectorAll('.cnode')) {
    node.onclick = (event) => {
      event.stopPropagation();
      const id = node.dataset.nid;
      const kidCount = (canvas.children.get(id) || []).length;
      canvas.selected = id;
      // 单击 = 详情；若它是收起的父节点，顺手展开一级（不回缩，收起用双击 /「−」/ 收起全部）
      if (kidCount && canvas.collapsed.has(id)) {
        canvas.userTouched = true;
        canvas.collapsed.delete(id);
      }
      showNodeDetail(id);
      renderCanvas();
    };
    node.ondblclick = (event) => {
      event.stopPropagation();
      const id = node.dataset.nid;
      canvas.userTouched = true;
      if (canvas.collapsed.has(id)) canvas.collapsed.delete(id); else canvas.collapsed.add(id);
      renderCanvas();
    };
  }
  for (const tool of document.querySelectorAll('.canvasTools [data-zoom]')) {
    tool.onclick = () => {
      const action = tool.dataset.zoom;
      if (action === 'in') canvas.zoom = Math.min(2.2, canvas.zoom * 1.15);
      else if (action === 'out') canvas.zoom = Math.max(0.6, canvas.zoom / 1.15);
      else {
        const box = el('canvasWrap').getBoundingClientRect();
        canvas.zoom = Math.max(0.6, Math.min(1.4, (box.height - 70) / Math.max(480, maxY + 40)));
        canvas.x = 40; canvas.y = 40;
      }
      el('canvasWorld').style.transform = 'translate(' + canvas.x + 'px,' + canvas.y + 'px) scale(' + canvas.zoom + ')';
    };
  }
  el('helpMask').classList.toggle('open', canvas.help);
  wrap.style.display = 'block';
  el('view').style.display = 'none';
  el('nodeDetail').classList.toggle('open', Boolean(canvas.selected));
}
function showNodeDetail(id) {
  const node = canvas.nodes.find((n) => n.id === id);
  const panel = el('nodeDetail');
  if (!node) { panel.classList.remove('open'); return; }
  const inEdges = canvas.edges.filter((e) => e.to === id);
  panel.innerHTML = '<div class="row"><span>节点</span><span>' + esc(node.title) + '</span></div>' +
    '<div class="row"><span>类型</span><span>' + esc(node.kind) + '</span></div>' +
    (node.meta.owner ? '<div class="row"><span>负责人</span><span>' + esc(node.meta.owner) + '</span></div>' : '') +
    (node.meta.status ? '<div class="row"><span>状态</span><span>' + esc(node.meta.status) + '</span></div>' : '') +
    (node.meta.criteria ? '<div class="row"><span>判据</span><span>' + esc(String(node.meta.criteria).slice(0, 80)) + '</span></div>' : '') +
    (node.meta.evidence ? '<div class="row"><span>证据</span><span>' + esc(node.meta.evidence) + '</span></div>' : '') +
    (node.meta.note ? '<div class="row"><span>备注</span><span>' + esc(String(node.meta.note).slice(0, 80)) + '</span></div>' : '') +
    '<div class="row"><span>最后更新</span><span>' + esc(node.meta.at || '-') + '</span></div>' +
    '<div class="row"><span>入边</span><span>' + inEdges.length + ' 条</span></div>';
  panel.classList.add('open');
}
function bindCanvas() {
  const wrap = el('canvasWrap');
  const q = el('canvasQ');
  if (q) q.addEventListener('input', () => { canvas.q = q.value || ''; renderCanvas(); if (q === document.activeElement) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
  let dragging = false;
  let startX = 0; let startY = 0; let originX = 0; let originY = 0;
  wrap.addEventListener('mousedown', (event) => {
    if (event.target.closest('.cnode') || event.target.closest('.nodeDetail') || event.target.closest('.canvasChips')) return;
    dragging = true; startX = event.clientX; startY = event.clientY; originX = canvas.x; originY = canvas.y;
    wrap.classList.add('dragging');
  });
  window.addEventListener('mousemove', (event) => {
    if (!dragging) return;
    canvas.x = originX + (event.clientX - startX);
    canvas.y = originY + (event.clientY - startY);
    el('canvasWorld').style.transform = 'translate(' + canvas.x + 'px,' + canvas.y + 'px) scale(' + canvas.zoom + ')';
  });
  window.addEventListener('mouseup', () => { dragging = false; wrap.classList.remove('dragging'); });
  wrap.addEventListener('wheel', (event) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    canvas.zoom = Math.max(0.6, Math.min(2.2, canvas.zoom * factor));
    el('canvasWorld').style.transform = 'translate(' + canvas.x + 'px,' + canvas.y + 'px) scale(' + canvas.zoom + ')';
  }, { passive: false });
  window.addEventListener('keydown', (event) => {
    if (state.view !== 'canvas') return;
    const tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === '?') { event.preventDefault(); canvas.help = !canvas.help; renderCanvas(); return; }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (canvas.help) { canvas.help = false; }
      else if (canvas.only) { canvas.only = canvas.path.pop() ?? null; }
      else if (canvas.selected) { canvas.selected = null; }
      renderCanvas();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      canvas.userTouched = true;
      // Tab = 展开全部；Shift+Tab = 收起全部（#3245 spec）
      if (event.shiftKey) for (const node of canvas.nodes) if ((canvas.children.get(node.id) || []).length) canvas.collapsed.add(node.id);
      else canvas.collapsed.clear();
      renderCanvas();
      return;
    }
    if (event.shiftKey && (event.key === '!' || event.key === '1')) {
      event.preventDefault();
      canvas.zoom = 1; canvas.x = 20; canvas.y = 20; canvas.only = null; canvas.path = []; canvas.collapsed.clear();
      renderCanvas();
      return;
    }
    if (event.key.startsWith('Arrow') && canvas.order.length) {
      event.preventDefault();
      const idx = Math.max(0, canvas.order.indexOf(canvas.selected));
      const step = (event.key === 'ArrowDown' || event.key === 'ArrowRight') ? 1 : -1;
      const next = canvas.order[(idx + step + canvas.order.length) % canvas.order.length];
      canvas.selected = next;
      showNodeDetail(next);
      renderCanvas();
    }
  });
}

const COMPARE_PKG = { 'ROOM-082': 'dsh-team-room', 'BILI-101': 'dsh-bilibili-upload' };
function releasePackageForCompare(ref) {
  if (!ref) return '';
  for (const pkg of RELEASE_HISTORY.packages || []) {
    for (const version of pkg.versions || []) if (version.compareRef === ref) return pkg.pkg;
  }
  const mapped = COMPARE_PKG[ref] || '';
  return mapped && (RELEASE_HISTORY.packages || []).some((pkg) => pkg.pkg === mapped) ? mapped : '';
}
function releaseIdFor(pkg, version) {
  const release = (META.releases || []).find((item) => item.pkg === pkg && item.version === version && item.status === 'pending');
  return release ? release.id : null;
}
function releaseDetailHtml(pkg, version) {
  const item = (pkg.versions || []).find((entry) => entry.version === version) || {};
  const releaseId = releaseIdFor(pkg.pkg, version);
  return '<div class="reldetail"><div><b>' + esc(pkg.pkg + '@' + version) + '</b> <span class="meta">' + esc(item.status || '') + ' · ' + esc(item.at || '') + ' · ' + esc(item.by || '') + '</span></div><div class="pd-line">改了什么：' + esc(item.changes || '无记录') + '</div><div class="pd-line meta">证据：' + esc(item.evidence || '无 ledger 记录') + '</div>' + (item.ref ? '<div class="pd-line meta">台账：' + esc(item.ref) + '</div>' : '') + (item.compareRef ? '<div class="pd-line meta">版本对比：<button data-rel-goto-compare="' + esc(item.compareRef) + '">' + esc(item.compareRef) + ' → 打开对比页</button></div>' : '') + (releaseId ? '<div class="pd-line"><button data-rel-act="approve" data-id="' + releaseId + '">批准</button> <button data-rel-act="reject" data-id="' + releaseId + '">拒绝</button></div>' : '') + '</div>';
}
function releaseGroupsHtml() {
  const packages = (RELEASE_HISTORY.packages || []).filter((pkg) => Array.isArray(pkg.versions) && pkg.versions.length);
  if (!packages.length) return '';
  return packages.map((pkg) => {
    const open = state.relOpen.has(pkg.pkg);
    const latest = pkg.versions[0] || {};
    const rows = open ? pkg.versions.map((version) => {
      const key = pkg.pkg + '@' + version.version;
      return '<div class="relver' + (state.relSel === key ? ' on' : '') + '" data-rel-ver="' + esc(key) + '"><b>' + esc(version.version) + '</b> <span class="meta">' + esc(version.status || '') + ' · ' + esc(version.at || '') + ' · ' + esc(version.by || '') + '</span><div class="relchanges">' + esc(version.changes || '无记录') + '</div></div>';
    }).join('') : '';
    const detail = open && state.relSel && state.relSel.startsWith(pkg.pkg + '@') ? releaseDetailHtml(pkg, state.relSel.slice(pkg.pkg.length + 1)) : '';
    return '<div class="relgroup" data-pkg="' + esc(pkg.pkg) + '"><div class="relhead" data-rel-toggle="' + esc(pkg.pkg) + '"><span class="arrow">' + (open ? '▼' : '▶') + '</span><b>' + esc(pkg.pkg) + '</b> <span class="meta">' + esc(latest.version || '') + ' · ' + pkg.versions.length + ' 个版本 · ' + esc(latest.status || '') + '</span></div>' + rows + detail + '</div>';
  }).join('');
}
function taskStatusBadge(status) {
  const map = {
    open: ['待开工', ''], planned: ['待开工', ''], in_progress: ['进行中', ''],
    blocked: ['卡住', ''], delivered: ['已交付·待验收', 'tag-orange'],
    verified: ['已验收', 'tag-green'], accepted: ['已验收', 'tag-green'],
    reopened: ['已退回', 'tag-red'], returned: ['已退回', 'tag-blue'], done: ['完成', 'tag-green'],
  };
  const item = map[status] || [status || '未知', ''];
  return '<span class="tag ' + item[1] + '">' + esc(item[0]) + '</span>';
}
function pendingItemsBlock() {
  return PENDING
    ? '<div id="pendingList">' + (pendingItems().length ? pendingItems().map((p) => '<div class="rowitem"><b>' + esc(p.id) + '</b> ' + esc(p.title || '') + (p.status ? '<div class="pd-line meta">现状：' + esc(p.status) + '</div>' : '') + (p.action ? '<div class="pd-action">要你定：' + esc(p.action) + '</div>' : '') + (p.impact ? '<div class="pd-line meta">影响：' + esc(p.impact) + '</div>' : '') + '<div><input data-reply-input="' + esc(p.id) + '" placeholder="如：A / 已阅" style="background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:5px;padding:2px 6px;font-size:11px" /> <button data-reply="' + esc(p.id) + '">发到老板频道</button></div></div>').join('') : '<div class="empty">暂无待拍板</div>') + '</div>'
    : '<div class="empty">加载中…</div>';
}
function schedItem(item) {
  const statusMap = { active: ['进行中', 'tag-green'], paused: ['已暂停', 'tag-blue'], ended: ['已结束', ''] };
  const st = statusMap[item.status] || [item.status || '未知', ''];
  const isWb = item.source === 'WB';
  const source = isWb ? 'WB' : 'DSH';
  const open = state.schedOpen.has(item.key) ? ' open' : '';
  const lines = [];
  const plan = item.rrule || item.schedule || '';
  if (plan) lines.push('<div class="schedrule">计划：' + esc(String(plan).replace(/\\n/g, ' / ')) + '</div>');
  if (item.next) lines.push('<div class="meta">下次：' + esc(fmtSched(item.next)) + '</div>');
  if (item.last) lines.push('<div class="meta">上次：' + esc(fmtSched(item.last)) + '</div>');
  if (item.prompt) lines.push('<div class="meta">prompt（仅内部/老板可见）</div><pre>' + esc(item.prompt) + '</pre>');
  if (item.description) lines.push('<div class="meta">description</div><pre>' + esc(item.description) + '</pre>');
  if (!lines.length) lines.push('<div class="meta">（无 prompt/description）</div>');
  return '<details class="rowitem scheditem" data-sched-key="' + esc(item.key) + '"' + open + '><summary><span class="sched-src ' + (isWb ? 'wb' : 'dsh') + '">' + source + '</span><b>' + esc(item.title) + '</b> <span class="tag ' + st[1] + '">' + esc(st[0]) + '</span><span class="meta">' + (item.owner ? ' · ' + esc(item.owner) : '') + '</span></summary><div class="sched-body">' + lines.join('') + '</div></details>';
}
function schedulesBlock() {
  if (!SCHEDULES) return '<div class="empty">加载中…</div>';
  if (SCHEDULES.forbidden) return '<div class="empty">仅内部/老板可见（需要 internal token）</div>';
  if (!SCHEDULES.dsh && !SCHEDULES.wb) return '<div class="empty">定时任务读取失败：' + esc(SCHEDULES.error || '未知错误') + '</div>';
  const dsh = SCHEDULES.dsh || { items: [], counts: {}, available: false };
  const wb = SCHEDULES.wb || { items: [], counts: {}, available: false };
  const all = [].concat(dsh.items || [], wb.items || []);
  const nonEnded = all.filter((item) => item.status !== 'ended');
  const ended = all.filter((item) => item.status === 'ended');
  const filter = state.schedFilter || 'all';
  const shown = nonEnded.filter((item) => filter === 'all' || item.status === filter);
  const counts = { all: nonEnded.length, active: nonEnded.filter((item) => item.status === 'active').length, paused: nonEnded.filter((item) => item.status === 'paused').length };
  const parts = [];
  parts.push('<div class="schedbar"><span class="meta">DSH 实时 · WorkBuddy 快照 · 只读</span><a href="#" data-sched-open="1">打开 DSH 自动化任务页 ↗</a><button class="schedf" data-sched-refresh="1">刷新</button></div>');
  parts.push('<div class="meta">说明：3099 直开无 DSH 自动化页，请在 DSH 内打开协作室后点链接。</div>');
  parts.push('<div class="schedfilters">' + ['all', 'active', 'paused'].map((key) => '<button class="schedf ' + (filter === key ? 'on' : '') + '" data-sched-filter="' + key + '">' + (key === 'all' ? '全部' : key === 'active' ? '进行中' : '已暂停') + ' ' + counts[key] + '</button>').join('') + '</div>');
  parts.push('<div class="meta">DSH：进行中 ' + esc(String((dsh.counts && dsh.counts.active) || 0)) + ' / 已暂停 ' + esc(String((dsh.counts && dsh.counts.paused) || 0)) + ' / 已结束 ' + esc(String((dsh.counts && dsh.counts.ended) || 0)) + (dsh.available === false ? ' · 不可读（' + esc(dsh.error || 'unknown') + '）' : '') + '</div>');
  if (wb.available) {
    parts.push('<div class="meta">WorkBuddy：进行中 ' + esc(String((wb.counts && wb.counts.active) || 0)) + ' / 已暂停 ' + esc(String((wb.counts && wb.counts.paused) || 0)) + ' · 上次同步 ' + esc(fmtSched(wb.capturedAt) || '未知') + (wb.version ? ' · v' + esc(wb.version) : '') + '</div>');
  } else {
    parts.push('<div class="meta">WorkBuddy：WB 未同步' + (wb.error && wb.error !== 'not_found' ? '（快照读取失败：' + esc(wb.error) + '）' : '') + '</div>');
  }
  if (SCHEDULES.generatedAt) parts.push('<div class="meta">本次读取：' + esc(fmtSched(SCHEDULES.generatedAt)) + '</div>');
  if (shown.length) for (const item of shown) parts.push(schedItem(item));
  else if (nonEnded.length) parts.push('<div class="sched-empty">当前筛选下没有任务</div>');
  else parts.push('<div class="sched-empty">暂无进行中/已暂停任务</div>');
  if (ended.length) parts.push('<details class="sched-ended"><summary>已结束（' + ended.length + '）</summary>' + ended.map(schedItem).join('') + '</details>');
  return parts.join('');
}
function renderDrawer() {
  const kinds = {    boss: ['老板频道', MESSAGES.filter((m) => m.channel === 'boss').map((m) => '<div class="rowitem"><b>' + esc(m.from) + '</b> <span class="meta">' + esc(m.at) + '</span><div>' + esc(m.text) + '</div></div>')],
    tasks: ['任务', (META.tasks || []).map((t) => {
      const open = t.status === 'delivered';
      const actions = open
        ? '<button data-task-act="verify" data-id="' + t.id + '">验收</button> <button data-task-act="reopen" data-id="' + t.id + '">打回</button>'
        : '<button data-task-act="claim" data-id="' + t.id + '">认领</button> <button data-task-act="done" data-id="' + t.id + '">交付</button>';
      return '<div class="rowitem"><b>' + esc(t.pkg || '') + '</b> ' + taskStatusBadge(t.status) + ' <span class="meta">' + esc(t.assignedTo || t.owner || '') + (t.due ? ' · due ' + esc(t.due) : '') + (t.reopenCount ? ' · 退回 ' + esc(String(t.reopenCount)) : '') + '</span><div>' + esc(t.goal || '') + '</div>' + actions + '</div>';
    })],
    releases: ['发布 · 版本历史', [releaseGroupsHtml() || (META.releases || []).map((r) => '<div class="rowitem"><b>' + esc(r.pkg) + '</b> ' + esc(r.version) + ' <span class="meta">' + esc(r.kind || 'plugin') + ' · ' + esc(r.status) + ' · ' + esc(r.requestedBy || '') + '</span>' + (r.status === 'pending' ? ' <button data-rel-act="approve" data-id="' + r.id + '">批准</button> <button data-rel-act="reject" data-id="' + r.id + '">拒绝</button>' : '') + '</div>').join('')]],
    schedules: ['定时任务（只读）', [schedulesBlock()]],
    members: ['成员', (META.roster.members || []).map((m) => '<div class="rowitem"><b>' + esc(m.name) + '</b> <span class="meta">' + esc(m.current ? m.current.status + ' · ' + m.current.text : (m.role || '')) + '</span></div>')],
    ownership: ['归属', (META.ownership || []).map((o) => '<div class="rowitem"><b>' + esc(o.product) + '</b> → ' + esc(o.owner) + ' <span class="meta">' + esc((o.match || []).join('、')) + '</span></div>')],
    pending: ['待拍板', [pendingItemsBlock()]],
    activity: ['活动', (META.activities || []).slice(-30).reverse().map((a) => '<div class="rowitem"><b>' + esc(a.from) + '</b> <span class="meta">' + esc(a.status + ' · ' + fmt(a.at)) + '</span><div>' + esc(a.text) + '</div></div>')],
    settings: ['设置', [
      '<div class="settingrow"><span>外观</span><span>' + [['darkblue', '暗夜蓝'], ['light', '浅色'], ['ink', '墨水黑'], ['warm', '暖灰']].map(([key, label]) => '<button class="themebtn ' + (settings.theme === key ? 'on' : '') + '" data-theme="' + key + '">' + label + '</button>').join(' ') + '</span></div>',
      '<div class="settingrow"><span>通知（红点）</span><label><input type="checkbox" id="notifyToggle" ' + (settings.notify ? 'checked' : '') + ' /> 开启</label></div>',
      '<div class="settingrow"><span>版本</span><span class="meta">dsh-team-room ${version} · 视图/聊天/面板/画布（树）</span></div>',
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
      const act = node.dataset.taskAct;
      const statusMap = { claim: 'started', done: 'delivered', verify: 'verified', reopen: 'reopened' };
      const status = statusMap[act] || 'delivered';
      const prompts = { done: ['交付说明', 'delivered'], verify: ['验收说明', 'verified'], reopen: ['打回原因', 'reopened'] };
      const promptSpec = prompts[act];
      const text = promptSpec ? (prompt(promptSpec[0], '') || promptSpec[1]) : '已认领';
      await api('/report', { taskId: Number(node.dataset.id), from: who, status, text });
      await loadMeta(); render();
    };
  }
  for (const node of document.querySelectorAll('[data-rel-act]')) {
    node.onclick = async () => { await api('/release', { action: node.dataset.relAct, id: Number(node.dataset.id) }); await loadMeta(); await loadReleaseHistory(); render(); };
  }
  for (const node of document.querySelectorAll('[data-rel-toggle]')) {
    node.onclick = () => { const pkg = node.dataset.relToggle; if (state.relOpen.has(pkg)) state.relOpen.delete(pkg); else state.relOpen.add(pkg); state.relSel = null; renderDrawer(); };
  }
  for (const node of document.querySelectorAll('[data-rel-ver]')) {
    node.onclick = () => { state.relSel = state.relSel === node.dataset.relVer ? null : node.dataset.relVer; renderDrawer(); };
  }
  for (const node of document.querySelectorAll('[data-rel-goto-compare]')) {
    node.onclick = () => { state.drawer = false; state.search = ''; state.view = 'versions'; render(); };
  }
  for (const node of document.querySelectorAll('[data-reply]')) {
    node.onclick = () => replyPending(node.dataset.reply);
  }
  for (const node of document.querySelectorAll('[data-reply-input]')) {
    const draftKey = 'roomDraftPending-' + node.dataset.replyInput;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved && !node.value) node.value = saved;
    } catch { /* ignore */ }
    node.oninput = () => { try { localStorage.setItem(draftKey, node.value); } catch { /* ignore */ } };
  }
  for (const node of document.querySelectorAll('[data-sched-filter]')) node.onclick = () => { state.schedFilter = node.dataset.schedFilter; renderDrawer(); };
  for (const node of document.querySelectorAll('[data-sched-refresh]')) node.onclick = () => { loadSchedules().then(() => { if (state.drawer && state.dtab === 'schedules') renderDrawer(); }).catch(() => {}); };
  for (const node of document.querySelectorAll('[data-sched-open]')) node.onclick = (event) => { event.preventDefault(); try { window.parent.postMessage({ type: 'dsh-team-room:open-schedules' }, window.location.origin); } catch { /* ignore */ } };
  for (const node of document.querySelectorAll('details[data-sched-key]')) node.addEventListener('toggle', () => { const k = node.dataset.schedKey; if (node.open) state.schedOpen.add(k); else state.schedOpen.delete(k); });
  for (const node of document.querySelectorAll('.ptab')) node.classList.toggle('on', state.drawer && node.dataset.dtab === state.dtab);
  const clearSearch = el('searchClear');
  if (clearSearch) clearSearch.onclick = () => { state.search = ''; state.searchRows = []; render(); };
}
async function replyPending(id) {
  const input = document.querySelector('[data-reply-input="' + id + '"]');
  const option = (input && input.value ? input.value.trim() : '') || '已阅';
  await api('/message', { from: 'human', channel: 'boss', text: id + ' ' + option });
  if (input) input.value = '';
  try { localStorage.removeItem('roomDraftPending-' + id); } catch { /* ignore */ }
  await loadPending();
  render();
}
function pendingItems() { return (PENDING && PENDING.items) || (META.pending && META.pending.items) || []; }
async function loadPending() {
  try {
    const data = await api('/pending');
    if (data && Array.isArray(data.items)) { PENDING = data; META.pending = data; }
    return PENDING;
  } catch { return PENDING; }
}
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
    const seenHuman = Number((META.seen && META.seen.human) || 0);
    const n = settings.notify ? MESSAGES.filter((m) => m.channel === 'boss' && m.id > seenHuman).length : 0;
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
  const keepScroll = state.view === 'timeline' && !state.search;
  let prevTop = 0;
  if (keepScroll) { try { prevTop = Number(el('view').scrollTop || 0); } catch { prevTop = 0; } }
  renderChannelRow();
  renderMembers();
  renderTypeRow();
  const rows = filtered();
  if (state.search) {
    el('canvasWrap').style.display = 'none';
    el('view').style.display = '';
    el('view').innerHTML = renderSearchResults();
  } else if (state.view === 'canvas') {
    renderCanvas();
  } else {
    el('canvasWrap').style.display = 'none';
    el('view').style.display = '';
    el('view').innerHTML = state.view === 'timeline' ? renderTimeline(rows) : state.view === 'topics' ? renderTopics(rows) : renderVersions(rows);
  }
  // 重建 innerHTML 会重置滚动位置；时间线保留锚点，避免「加载更早」后跳回顶部 / 轮询时被拽走。
  if (keepScroll && prevTop > 0) {
    try { el('view').scrollTop = prevTop; } catch { /* ignore */ }
    requestAnimationFrame(() => { try { if (el('view').scrollTop !== prevTop) el('view').scrollTop = prevTop; } catch { /* ignore */ } });
  }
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
  for (const node of document.querySelectorAll('[data-goto-pkg]')) {
    node.onclick = () => {
      const pkg = node.dataset.gotoPkg;
      state.drawer = true; state.dtab = 'releases'; state.relOpen.add(pkg); state.relSel = null;
      loadReleaseHistory().then(() => { render(); if (state.drawer && state.dtab === 'releases') renderDrawer(); }).catch(() => {});
    };
  }
  // 「加载更早」在主视图里，renderDrawer 打开时不会跑；必须在这里绑。
  const earlier = el('loadEarlier');
  if (earlier) earlier.onclick = loadEarlier;
  const people = [...MESSAGES.reduce((map, m) => map.set(m.from, (map.get(m.from) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const types = [...MESSAGES.reduce((map, m) => map.set(m.type, (map.get(m.type) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1]);
  el('stats').textContent = '统计：总 ' + MESSAGES.length + ' 条 ｜ 按人 top5：' + people.map(([n, c]) => n + ' ' + c).join('、') + ' ｜ 按类型：' + types.map(([t, c]) => t + ' ' + c).join('、');
  for (const tab of document.querySelectorAll('.tab')) tab.classList.toggle('active', tab.dataset.view === state.view);
  for (const node of document.querySelectorAll('.ptab')) node.classList.toggle('on', state.drawer && node.dataset.dtab === state.dtab);
  el('drawer').classList.toggle('open', state.drawer);
  // 正在抽屉回复框打字时不重绘抽屉，避免 3s 刷新抢焦点（草稿已 localStorage 兜底）
  const activeEl = document.activeElement;
  const typingReply = activeEl && activeEl.dataset && activeEl.dataset.replyInput;
  if (state.drawer && !typingReply) renderDrawer();
  updateBadges();
}
async function send() {
  const text = el('text').value.trim();
  if (!text) return;
  try {
    await api('/message', { from: 'human', channel: state.channel === 'boss' ? 'team' : state.channel, text });
    el('text').value = '';
    try { localStorage.removeItem('roomDraftTeam'); } catch { /* ignore */ }
    await refreshNew();
    await loadMeta();
    render();
    el('view').scrollTop = 0;
  } catch { /* 发送失败保留原文 */ }
}
for (const tab of document.querySelectorAll('.tab')) tab.onclick = () => { state.view = tab.dataset.view; if (state.view === 'versions' && !versionsLoaded) loadVersions().then(() => render()); render(); };
for (const node of document.querySelectorAll('.ptab')) node.onclick = () => {
  const dtab = node.dataset.dtab;
  if (dtab === 'chat') { state.drawer = false; state.view = 'timeline'; render(); return; }
  if (dtab === 'boss') { clearLocalSeen(); markServerSeen('human').then(() => { renderChannelRow(); updateBadges(); }).catch(() => {}); }
  if (dtab === 'pending') { markPendingSeen(); loadPending().then(() => { if (state.drawer && state.dtab === 'pending') renderDrawer(); }).catch(() => {}); }
  if (dtab === 'schedules') { loadSchedules().then(() => { if (state.drawer && state.dtab === 'schedules') renderDrawer(); }).catch(() => {}); }
  if (dtab === 'releases' && !releaseHistoryLoaded) { loadReleaseHistory().then(() => { if (state.drawer && state.dtab === 'releases') renderDrawer(); }).catch(() => {}); }
  if (state.drawer && state.dtab === dtab) { state.drawer = false; } else { state.drawer = true; state.dtab = dtab; }
  render();
};
el('drawerBtn').onclick = () => {
  if (state.drawer && state.dtab === 'settings') state.drawer = false;
  else { state.drawer = true; state.dtab = 'settings'; }
  render();
};
el('membersBtn').onclick = () => {
  document.body.classList.toggle('members-collapsed');
  try { localStorage.setItem('roomMembersCollapsed', document.body.classList.contains('members-collapsed') ? '1' : '0'); } catch { /* ignore */ }
};
try { if (localStorage.getItem('roomMembersCollapsed') === '1') document.body.classList.add('members-collapsed'); } catch { /* ignore */ }
el('drawerClose').onclick = () => { state.drawer = false; render(); };
el('searchBtn').onclick = runSearch;
el('searchQ').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); runSearch(); } });
el('sendBtn').onclick = send;

// ⑤ 输入框聚焦展开到 7 行、失焦收回到 1 行；可手动拖拽
const composer = el('text');
try { const savedDraft = localStorage.getItem('roomDraftTeam'); if (savedDraft) composer.value = savedDraft; } catch { /* ignore */ }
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
composer.addEventListener('input', () => { acIndex = 0; renderAc(); try { localStorage.setItem('roomDraftTeam', composer.value); } catch { /* ignore */ } });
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
bindCanvas();
(async () => {
  try { await loadAll(); await Promise.all([loadMeta(), loadVersions(), loadReleaseHistory(), loadPending()]); clearLocalSeen(); render(); markServerSeen('human').then(() => { renderChannelRow(); updateBadges(); }).catch(() => {}); } catch (error) { el('view').innerHTML = '<div class="empty">加载失败：' + esc(error.message) + '</div>'; }
  setInterval(() => { refreshNew().catch(() => {}); }, 3000);
  setInterval(() => { loadMeta().then(() => { if (state.drawer) { const active = document.activeElement; const typingReply = active && active.dataset && active.dataset.replyInput; if (!typingReply) renderDrawer(); } updateBadges(); }).catch(() => {}); }, 6000);
})();
</script></body></html>`;
  const slimCss = `
  body[data-slim="a"] [data-dtab="boss"], body[data-slim="a"] [data-dtab="members"], body[data-slim="a"] [data-dtab="activity"] { display:none !important; }
  body[data-slim="a"] #chatTab { display:inline-block !important; }
  body[data-slim="a"] .tabs .tab { display:none !important; }
  body[data-slim="a"] [id^="members"] { display:none !important; }
  body[data-slim="a"] .taskpick { display:none !important; }
`;
  return page.replace('</style>', slimCss + '</style>').replace('<body>', '<body data-slim="a">');
}
