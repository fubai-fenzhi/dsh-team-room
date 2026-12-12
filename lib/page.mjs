// 协作室页面（QQ 群聊样式）。注意：整段是 String.raw，不能用模板字符串插值、不能写反引号。
// 状态展示的唯一来源：标签 + 颜色类。页面里用 /*STATUS_STYLE*/{} 占位，由 renderPage() 注入，
// 这样「后端状态」「页面标签」「颜色」只有一份定义，测试也能直接 import 它。
export const STATUS_STYLE = {
  open: { label: '待开工' },
  planned: { label: '待开工' },
  in_progress: { label: '进行中' },
  blocked: { label: '卡住' },
  delivered: { label: '已交付·待验收', cls: 'tag-orange' },
  verified: { label: '已验收', cls: 'tag-green' },
  accepted: { label: '已验收', cls: 'tag-green' },
  reopened: { label: '已退回', cls: 'tag-red' },
  returned: { label: '已退回', cls: 'tag-blue' },
  done: { label: '完成', cls: 'tag-green' },
};

export function renderPage() {
  return PAGE.replace('/*STATUS_STYLE*/{}', JSON.stringify(STATUS_STYLE));
}

export const PAGE = String.raw`<!doctype html>
<html lang="zh">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>协作室</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; background: #f2f3f5; color: #1f2329;
    font-family: "Microsoft YaHei", "PingFang SC", ui-sans-serif, system-ui, sans-serif;
    font-size: 14px;
  }
  button { font-family: inherit; }
  .muted { color: #8a919c; }
  .tag-orange { background: #fff3e0; color: #e06000; }
  .tag-green  { background: #e6f7e6; color: #1a7f37; }
  .tag-blue   { background: #e6f0ff; color: #1c5fd4; }
  .topbar {
    height: 58px; background: #fff; border-bottom: 1px solid #e6e8eb;
    display: flex; align-items: center; justify-content: space-between; padding: 0 16px;
  }
  .brand { display: flex; align-items: center; gap: 10px; }
  .logo {
    width: 32px; height: 32px; border-radius: 9px; background: linear-gradient(135deg, #12b7f5, #2b7cff);
    color: #fff; font-weight: 700; display: flex; align-items: center; justify-content: center;
  }
  .title { font-size: 15px; font-weight: 700; }
  .count { color: #8a919c; font-weight: 400; }
  .sub { font-size: 11px; color: #99a0aa; margin-top: 1px; }
  .topActions { display: flex; gap: 6px; }
  .iconBtn {
    width: 30px; height: 30px; border: 0; background: transparent; border-radius: 6px;
    cursor: pointer; color: #5a6472; font-size: 15px; line-height: 1;
  }
  .iconBtn:hover { background: #f0f2f5; }

  .tabs {
    display: flex; align-items: center; gap: 4px; padding: 8px 16px;
    background: #fff; border-bottom: 1px solid #e6e8eb;
  }
  .tab {
    border: 0; background: transparent; padding: 6px 12px; border-radius: 6px;
    cursor: pointer; color: #4e5969; font-size: 13px;
  }
  .tab:hover { background: #f0f2f5; }
  .tab.active { background: #e8f4ff; color: #0084ff; font-weight: 600; }
  .conn { margin-left: auto; font-size: 12px; color: #8a919c; }

  main { padding: 12px 16px 16px; }
  .panel { display: none; }
  .panel.active { display: block; }

  .chatWrap {
    display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 12px;
    height: calc(100vh - 150px); min-height: 460px;
  }
  .chatMain {
    background: #fff; border: 1px solid #e6e8eb; border-radius: 10px;
    display: flex; flex-direction: column; min-width: 0; overflow: hidden;
  }
  .chatBar {
    height: 44px; border-bottom: 1px solid #eef0f3; display: flex; align-items: center;
    justify-content: space-between; padding: 0 14px;
  }
  .chatName { font-weight: 600; font-size: 13px; color: #1f2329; }
  .atAll {
    border: 0; background: #e8f4ff; color: #0084ff; border-radius: 6px;
    padding: 5px 10px; font-size: 12px; cursor: pointer;
  }
  .atAll:hover { background: #d8ebff; }
  .chatTools { display: flex; align-items: center; gap: 6px; margin-left: auto; }
  .chatTools input[type="date"], .chatTools input[type="search"] {
    height: 26px; border: 1px solid #e3e6ea; border-radius: 6px; padding: 0 6px;
    font-size: 12px; color: #1f2329; background: #fff; min-width: 0;
  }
  .chatTools input[type="search"] { width: 130px; }
  .chatTools button {
    height: 26px; border: 1px solid #e3e6ea; background: #fff; border-radius: 6px;
    padding: 0 8px; font-size: 12px; color: #3b4148; cursor: pointer;
  }
  .chatTools button:hover { background: #f5f7fa; }
  .chatTools .chip { font-size: 12px; color: #8a919b; }

  .log {
    flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px; background: #f7f8fa;
  }
  .msg { display: flex; gap: 10px; margin-bottom: 16px; align-items: flex-start; }
  .msg.mine { flex-direction: row-reverse; }
  .avatar {
    width: 36px; height: 36px; border-radius: 50%; color: #fff; flex: none;
    display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600;
  }
  .body { max-width: 68%; }
  .msg.mine .body { text-align: right; }
  .meta { font-size: 11px; color: #99a0aa; margin-bottom: 4px; }
  .meta .whoName { color: #6b7480; margin-right: 6px; }
  .bubble {
    display: inline-block; text-align: left; background: #fff; border-radius: 10px;
    padding: 9px 12px; line-height: 1.55; white-space: pre-wrap; word-break: break-word;
    box-shadow: 0 1px 2px rgba(31, 35, 41, .06);
  }
  .msg.mine .bubble { background: #12b7f5; color: #fff; }
  .empty { color: #99a0aa; text-align: center; padding: 40px 0; font-size: 13px; }

  .composer { border-top: 1px solid #eef0f3; padding: 10px 14px 12px; background: #fff; }
  textarea {
    width: 100%; border: 0; outline: none; resize: none; font-family: inherit;
    font-size: 14px; line-height: 1.5; color: #1f2329; background: transparent;
  }
  .sendRow { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
  .hint { font-size: 11px; color: #b0b6bf; }
  .send {
    background: #12b7f5; color: #fff; border: 0; border-radius: 6px;
    padding: 7px 22px; font-size: 13px; cursor: pointer;
  }
  .send:hover { background: #0aa8e4; }

  .side {
    background: #fff; border: 1px solid #e6e8eb; border-radius: 10px;
    display: flex; flex-direction: column; overflow: hidden;
  }
  .sideHead {
    padding: 10px 12px; border-bottom: 1px solid #eef0f3; font-size: 13px; font-weight: 600;
    display: flex; flex-direction: column; gap: 8px;
  }
  .sideHead input {
    border: 1px solid #e6e8eb; border-radius: 6px; padding: 5px 8px; font-size: 12px;
    outline: none; background: #fafbfc;
  }
  .memberList { list-style: none; margin: 0; padding: 6px; overflow-y: auto; flex: 1; min-height: 0; }
  .member {
    display: flex; align-items: center; gap: 8px; padding: 6px 6px; border-radius: 8px; cursor: pointer;
  }
  .member:hover { background: #f5f6f8; }
  .member .avatar { width: 28px; height: 28px; font-size: 12px; }
  .mInfo { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .mName { font-size: 12.5px; color: #1f2329; }
  .mRole { font-size: 11px; color: #99a0aa; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge {
    font-size: 10px; color: #8a919c; border: 1px solid #e6e8eb; border-radius: 4px;
    padding: 1px 4px; flex: none; max-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .badge.owner { color: #ff8f1f; border-color: #ffd9a8; background: #fff8f0; }
  .stateDot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; margin-right: 4px; background: #c9ced6; }
  .stateDot.working { background: #12b7f5; }
  .stateDot.done { background: #35c759; }
  .stateDot.blocked, .stateDot.error { background: #ff5b5b; }
  .unread { background: #ff5b5b; color: #fff; font-size: 10px; border-radius: 9px; padding: 0 5px; line-height: 16px; margin-left: 4px; flex: none; }
  .receipt { font-size: 11px; margin-top: 4px; color: #99a0aa; }
  .receipt.ok { color: #35c759; }

  .card {
    background: #fff; border: 1px solid #e6e8eb; border-radius: 10px; padding: 14px;
  }
  .card + .card { margin-top: 12px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
  .row input, .row select {
    border: 1px solid #e6e8eb; border-radius: 6px; padding: 7px 9px; font-size: 13px;
    background: #fafbfc; outline: none;
  }
  .row input:focus { border-color: #12b7f5; background: #fff; }
  .primary {
    background: #12b7f5; color: #fff; border: 0; border-radius: 6px; padding: 7px 16px;
    font-size: 13px; cursor: pointer;
  }
  .primary:hover { background: #0aa8e4; }
  .ghost {
    background: #fff; color: #4e5969; border: 1px solid #e6e8eb; border-radius: 6px;
    padding: 4px 10px; font-size: 12px; cursor: pointer;
  }
  .ghost:hover { border-color: #12b7f5; color: #0084ff; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #f0f2f5; font-size: 13px; }
  th { color: #8a919c; font-weight: 500; font-size: 12px; background: #fafbfc; }
  .tag { font-size: 11px; padding: 2px 7px; border-radius: 999px; background: #f0f2f5; color: #4e5969; }
  .warn { color: #ff8f1f; }
  .conflict {
    background: #fff2f0; border: 1px solid #ffccc7; color: #cf1322;
    padding: 8px 12px; border-radius: 8px; margin-bottom: 10px; font-size: 13px;
  }
  .ok { color: #35c759; }
  .pendingList { display: flex; flex-direction: column; gap: 10px; }
  .pendingItem { border: 1px solid #eef0f3; border-radius: 8px; padding: 10px 12px; }
  .pTitle { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .pField { display: flex; gap: 8px; font-size: 13px; margin: 3px 0; }
  .pKey { color: #8a919c; flex: none; width: 88px; }
  .pReply { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
  .pReply input { flex: 1; min-width: 160px; border: 1px solid #e6e8eb; border-radius: 6px; padding: 6px 8px; font-size: 12px; background: #fafbfc; outline: none; }
  .pReply input:focus { border-color: #12b7f5; background: #fff; }
  .pDone { color: #35c759; font-size: 12px; }
</style>
</head>
<body>
<header class="topbar">
  <div class="brand">
    <span class="logo">协</span>
    <div>
      <div class="title">协作室 <span class="count" id="memberCount">(0)</span></div>
      <div class="sub">你 + AI 会话 · 聊天 / 任务 / 发布 / 名册</div>
    </div>
  </div>
  <div class="topActions">
    <a class="iconBtn" href="views" title="视图（时间线/话题合并/版本对比）" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center">视图</a>
    <button class="iconBtn" id="refreshBtn" title="立即刷新">⟳</button>
    <button class="iconBtn" data-goto="tasks" title="任务板">☰</button>
    <button class="iconBtn" data-goto="members" title="名册">👥</button>
  </div>
</header>

<nav class="tabs">
  <button class="tab active" data-tab="chat">聊天</button>
  <button class="tab" data-tab="boss">老板</button>
  <button class="tab" data-tab="pending">待拍板 <span class="count" id="pendingCount">0</span></button>
  <button class="tab" data-tab="tasks">任务板</button>
  <button class="tab" data-tab="releases">发布请求</button>
  <button class="tab" data-tab="members">成员</button>
  <button class="tab" data-tab="ownership">归属</button>
  <button class="tab" data-tab="activity">活动</button>
  <span class="conn" id="conn">连接中…</span>
</nav>

<main>
  <section class="panel active" id="panel-chat">
    <div id="conflictBar" class="conflict" style="display:none"></div>
    <div class="chatWrap">
      <div class="chatMain">
        <div class="chatBar">
          <span class="chatName">协作室 · 群聊</span>
          <div class="chatTools">
            <input type="date" id="msgDate" title="按日期查看（清空=回到今天）" />
            <input type="search" id="msgSearch" placeholder="搜消息/发送人" />
            <button id="msgSearchBtn" title="服务端搜索">搜</button>
            <span class="chip" id="chatChip">今天</span>
            <button id="loadOlder" title="加载更早" style="display:none">加载更早</button>
            <button class="atAll" id="atAll">@全体成员</button>
          </div>
        </div>
        <div class="log" id="log"></div>
        <div class="composer">
          <textarea id="text" rows="3" placeholder="说点什么…（Enter 发送，Shift+Enter 换行）"></textarea>
          <div class="sendRow">
            <span class="hint">AI 会话通过 /api/state 轮询看到这里</span>
            <button class="send" id="sendBtn">发送</button>
          </div>
        </div>
      </div>

      <aside class="side">
        <div class="sideHead">
          <span>群成员 <span class="count" id="sideCount">0</span></span>
          <input id="memberSearch" placeholder="搜索成员" />
        </div>
        <ul class="memberList" id="memberList"></ul>
      </aside>
    </div>
  </section>

  <section class="panel" id="panel-boss">
    <div class="chatWrap">
      <div class="chatMain">
        <div class="chatBar">
          <span class="chatName">协作室 · 老板</span>
          <span class="hint">只显示 channel=boss 的简报和老板本人的消息；群聊里看不到</span>
        </div>
        <div class="log" id="logBoss"></div>
        <div class="composer">
          <textarea id="textBoss" rows="2" placeholder="写一条老板简报…（在「老板」标签发送，自动带 channel=boss）"></textarea>
          <div class="sendRow">
            <span class="hint">阿衡用 /api/message + channel=boss 发简报</span>
            <button class="send" id="sendBossBtn">发送</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="panel" id="panel-pending">
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <span>待拍板清单</span>
        <span class="muted" style="font-size:12px">数据源：coordination/PENDING-DECISIONS.md（只读）</span>
      </div>
      <div class="pendingList" id="pendingList"></div>
      <div class="muted" style="margin-top:10px;font-size:12px">点「回复」把选项发到老板频道（channel=boss）；不改决策状态、不写文件。</div>
    </div>
  </section>

  <section class="panel" id="panel-tasks">
    <div class="card">
      <div class="row">
        <input id="taskPkg" placeholder="插件/包名，如 dsh-publish-helper" style="flex:1;min-width:220px" />
        <input id="taskVer" placeholder="版本（可选）" style="width:150px" />
        <input id="taskOwner" placeholder="负责人（成员名）" style="width:160px" />
        <input id="taskGoal" placeholder="目标 / 备注" style="flex:1;min-width:200px" />
        <button class="primary" id="addTaskBtn">添加任务</button>
      </div>
      <table>
        <thead><tr><th>包</th><th>版本</th><th>负责人</th><th>状态</th><th>验收人</th><th>目标</th><th>更新</th><th></th></tr></thead>
        <tbody id="taskRows"></tbody>
      </table>
    </div>
  </section>

  <section class="panel" id="panel-releases">
    <div class="card">
      <div class="row">
        <input id="relPkg" placeholder="包名" style="flex:1;min-width:220px" />
        <input id="relVer" placeholder="版本" style="width:140px" />
        <input id="relBy" placeholder="请求者" style="width:160px" />
        <select id="relKindFilter" title="按类型过滤">
          <option value="">全部类型</option>
          <option value="plugin">plugin</option>
          <option value="video">video</option>
          <option value="comment">comment</option>
          <option value="post">post</option>
          <option value="card">card</option>
          <option value="market">market</option>
        </select>
        <button class="primary" id="requestReleaseBtn">提交发布请求</button>
      </div>
      <table>
        <thead><tr><th>类型</th><th>包 / 目标</th><th>版本 / 内容</th><th>请求者 / 批准</th><th>状态</th><th>时间 / 证据</th><th></th></tr></thead>
        <tbody id="relRows"></tbody>
      </table>
    </div>
  </section>

  <section class="panel" id="panel-members">
    <div class="card">
      <table>
        <thead><tr><th>名字</th><th>角色</th><th>在做什么</th><th>最近做完</th><th>最后汇报</th></tr></thead>
        <tbody id="memRows"></tbody>
      </table>
      <div class="muted" id="unregNote" style="margin-top:10px;font-size:12px"></div>
    </div>
  </section>

  <section class="panel" id="panel-ownership">
    <div class="card">
      <table>
        <thead><tr><th>产物</th><th>唯一 owner</th><th>识别关键词</th><th>备注</th></tr></thead>
        <tbody id="ownRows"></tbody>
      </table>
      <div class="muted" style="margin-top:10px;font-size:12px">数据源：coordination/ownership.json · 有人在非 owner 产物上开工，聊天上方会出现红条警告</div>
    </div>
  </section>

  <section class="panel" id="panel-activity">
    <div class="card">
      <table>
        <thead><tr><th>会话</th><th>状态</th><th>在做什么</th><th>时间</th></tr></thead>
        <tbody id="actRows"></tbody>
      </table>
    </div>
  </section>
</main>

<script>
let state = { messages: [], tasks: [], releases: [], activities: [], members: [], roster: { members: [], unregistered: [] } };
let lastActId = 0;
let lastMsgId = 0;
// 历史分页/搜索：默认只拉当天 ≤200 条；按日期查一天；关键字走服务端过滤（limit 50）
let chatView = { mode: 'today', date: '', q: '' };
let chatHasMore = false;
let chatNextBefore = 0;
const todayStartIso = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const dayRange = (value) => {
  const start = new Date(value + 'T00:00:00');
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { since: start.toISOString(), until: end.toISOString() };
};
function chatParams({ mode, date, q } = chatView) {
  const sp = new URLSearchParams();
  if (mode === 'date' && date) {
    const range = dayRange(date);
    sp.set('since', range.since);
    sp.set('until', range.until);
    sp.set('limit', '200');
  } else if (mode === 'search' && q) {
    sp.set('q', q);
    sp.set('limit', '50');
  } else {
    sp.set('since', todayStartIso());
    sp.set('limit', '200');
  }
  return sp.toString();
}
function updateChatChip() {
  const chip = document.getElementById('chatChip');
  if (chip) chip.textContent = chatView.mode === 'search'
    ? '搜「' + chatView.q + '」'
    : (chatView.mode === 'date' ? chatView.date : '今天');
  const older = document.getElementById('loadOlder');
  if (older) older.style.display = chatHasMore ? '' : 'none';
}
async function loadChat(next = {}) {
  chatView = { ...chatView, ...next };
  const data = await api('/api/state?' + chatParams());
  state = { ...data, messages: data.messages ?? [] };
  chatHasMore = Boolean(data.hasMore);
  chatNextBefore = data.nextBefore || (state.messages[0] ? state.messages[0].id : 0);
  lastMsgId = state.messages.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);
  updateChatChip();
  render();
  renderBoss();
  renderPending();
}
async function loadOlder() {
  if (!chatHasMore || !chatNextBefore) return;
  const sp = new URLSearchParams({ before: String(chatNextBefore), limit: '100' });
  if (chatView.mode === 'date' && chatView.date) {
    const range = dayRange(chatView.date);
    sp.set('since', range.since);
  }
  const data = await api('/api/state?' + sp.toString());
  const known = new Set(state.messages.map((m) => m.id));
  const older = (data.messages ?? []).filter((m) => !known.has(m.id));
  state.messages = [...older, ...state.messages].sort((a, b) => Number(a.id) - Number(b.id));
  chatHasMore = Boolean(data.hasMore);
  chatNextBefore = older.length ? older[0].id : 0;
  updateChatChip();
  render();
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rich = (s) => esc(s).replace(/\n/g, '<br>');
const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const hm = d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
  return d.toDateString() === now.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
};
const initials = (name) => {
  const s = String(name ?? '?');
  return s.length <= 3 ? s.slice(-1) : s.slice(0, 1).toUpperCase();
};
const hue = (name) => {
  let h = 0;
  for (const ch of String(name ?? '?')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
};
const avatar = (name) => '<span class="avatar" style="background:hsl(' + hue(name) + ' 62% 58%)">' + esc(initials(name)) + '</span>';

document.querySelectorAll('.tab').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
    // 面板刚显示时 clientHeight 才有值：直接把消息列表拉到底（否则会停在最早的消息）
    const pane = { chat: 'log', boss: 'logBoss' }[btn.dataset.tab];
    if (pane) {
      const el = document.getElementById(pane);
      if (el) requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    }
  };
});
document.querySelectorAll('[data-goto]').forEach((btn) => {
  btn.onclick = () => {
    const target = document.querySelector('.tab[data-tab="' + btn.dataset.goto + '"]');
    if (target) target.click();
  };
});

// 页面可能挂在两种位置：独立端口根路径（/api/*），或插件前缀下（/team-room/api/*）。
// 按当前路径推导前缀，避免挂到 /team-room/ 后请求打到 DSH 自己的 /api。
const API_BASE = window.location.pathname.indexOf('/team-room') === 0 ? '/team-room/api' : '/api';

async function api(path, body) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const url = API_BASE + String(path).replace(/^\/api/, '');
  const response = await fetch(url, options);
  return response.json();
}

function renderOne(m) {
    const mine = m.from === 'human';
    const bubble = rich(m.text);
    const who = mine ? '我' : m.from;
    const head = '<div class="meta"><span class="whoName">' + esc(who) + '</span><span class="time">' + esc(fmt(m.at)) + '</span></div>';
    const badge = m.channel === 'boss' ? '<span class="muted"> · 老板简报</span>' : '';
    if (mine) {
      return '<div class="msg mine">' + avatar('human') + '<div class="body">' + head + '<div class="bubble">' + bubble + '</div></div></div>';
    }
    return '<div class="msg">' + avatar(m.from) + '<div class="body">' + head + badge + '<div class="bubble">' + bubble + '</div></div></div>';
}

function render() {
  const log = document.getElementById('log');
  const prevTop = log.scrollTop;
  const atBottom = prevTop + log.clientHeight >= log.scrollHeight - 60;
  const seenMap = state.seen ?? {};
  const rosterMembers = (state.roster && state.roster.members) || [];
  const teamMessages = (state.messages ?? []).filter((m) => m.channel !== 'boss');
  const msgSig = teamMessages.length + '|' + (teamMessages.length ? teamMessages[teamMessages.length - 1].id : 0) + '|' + JSON.stringify(seenMap);
  const logHtml = teamMessages.map((m) => {
    const mine = m.from === 'human';
    const bubble = rich(m.text);
    const who = mine ? '我' : m.from;
    const head = '<div class="meta"><span class="whoName">' + esc(who) + '</span><span class="time">' + esc(fmt(m.at)) + '</span></div>';
    if (mine) {
      const read = rosterMembers.filter((member) => Number(seenMap[member.name] ?? 0) >= m.id).map((member) => member.name);
      const pending = rosterMembers.filter((member) => Number(seenMap[member.name] ?? 0) < m.id).map((member) => member.name);
      const replied = rosterMembers
        .filter((member) => (state.messages ?? []).some((later) => later.from === member.name && later.id > m.id))
        .map((member) => member.name);
      const readNoReply = read.filter((name) => replied.indexOf(name) === -1);
      const parts = [];
      parts.push('<span class="muted">已读 ' + read.length + '/' + rosterMembers.length + '</span>');
      if (readNoReply.length) {
        parts.push('<span class="warn">已读未回：' + esc(readNoReply.slice(0, 4).join('、')) + (readNoReply.length > 4 ? '…' : '') + '</span>');
      }
      if (pending.length) {
        parts.push('<span class="muted">未读：' + esc(pending.slice(0, 4).join('、')) + (pending.length > 4 ? '…' : '') + '</span>');
      }
      const receipt = rosterMembers.length
        ? '<div class="receipt' + (pending.length === 0 && readNoReply.length === 0 ? ' ok' : '') + '">' + parts.join(' · ') + '</div>'
        : '';
      return '<div class="msg mine">' + avatar('human') + '<div class="body">' + head + '<div class="bubble">' + bubble + '</div>' + receipt + '</div></div>';
    }
    return '<div class="msg">' + avatar(m.from) + '<div class="body">' + head + '<div class="bubble">' + bubble + '</div></div></div>';
  }).join('') || '<div class="empty">还没有消息。下面选个身份，说句话试试。</div>';
  if (log.__msgSig !== msgSig) { log.__msgSig = msgSig; log.innerHTML = logHtml; }
  // 滚动位置：首次进入尽量恢复上次读到的地方；之后只在你本来就在底部时才跟到底
  if (log.clientHeight === 0) {
    // 面板隐藏时 scrollHeight 恒为 0，不能在这里定位；切到该页签时由 tab 处理器拉到底
  } else if (!window.__roomFirstRender) {
    window.__roomFirstRender = true;
    let saved = 0;
    try { saved = Number(localStorage.getItem('roomScrollTop') || 0); } catch { saved = 0; }
    if (saved > 0) log.scrollTop = Math.min(saved, log.scrollHeight);
    else log.scrollTop = log.scrollHeight;
  } else if (atBottom) {
    log.scrollTop = log.scrollHeight;
  } else {
    log.scrollTop = Math.min(prevTop, Math.max(0, log.scrollHeight - log.clientHeight));
  }

  document.getElementById('taskRows').innerHTML = (state.tasks ?? []).map((t) =>
    '<tr><td>' + esc(t.pkg) + '</td><td>' + esc(t.version ?? '') + '</td><td>' + esc(t.assignedTo ?? t.owner ?? '') +
    '</td><td><span class="tag ' + esc(statusClass(t.status)) + '">' + esc(statusLabel(t.status)) + '</span>' +
      (t.status === 'returned' && t.returnReason ? '<div class="muted">退回：' + esc(t.returnReason) + '</div>' : '') +
      '</td><td>' + esc(t.reviewer ?? '') + '</td><td>' + esc(t.goal ?? '') +
    '</td><td class="muted">' + esc(fmt(t.updatedAt)) + '</td><td>' +
    '<button class="ghost" data-act="claim" data-id="' + t.id + '">认领</button> ' +
    '<button class="ghost" data-act="done" data-id="' + t.id + '">完成</button> ' +
    '<button class="ghost" data-act="blocked" data-id="' + t.id + '">阻塞</button>' +
    '</td></tr>'
  ).join('') || '<tr><td colspan="7" class="muted">暂无任务</td></tr>';

  const releaseRows = (state.releases ?? []).map((r) => ({
    kind: r.kind ?? 'plugin',
    title: r.pkg,
    detail: r.version,
    who: r.requestedBy ?? '',
    status: r.status,
    when: fmt(r.at),
    releaseId: r.id,
  }));
  const ledgerRows = (state.publishLedger ?? []).map((r) => ({
    kind: String(r.kind ?? 'post'),
    title: [r.target, r.content].filter(Boolean).join(' · '),
    detail: r.evidence ?? '',
    who: r.approver ?? '',
    status: r.status ?? '',
    when: '',
    ledgerId: r.id ?? '',
  }));
  const kindFilter = document.getElementById('relKindFilter')?.value || '';
  const allReleaseRows = [...releaseRows, ...ledgerRows]
    .filter((row) => !kindFilter || row.kind === kindFilter);
  document.getElementById('relRows').innerHTML = allReleaseRows.map((row) =>
    '<tr><td><span class="tag">' + esc(row.kind) + '</span></td><td>' + esc(row.title ?? '') +
    '</td><td>' + esc(String(row.detail ?? '').slice(0, 80)) + '</td><td>' + esc(row.who ?? '') +
    '</td><td><span class="tag">' + esc(row.status ?? '') + '</span></td><td class="muted">' + esc(row.when ?? '') +
    '</td><td>' + (row.releaseId && row.status === 'pending'
      ? '<button class="ghost" data-act="approve" data-id="' + row.releaseId + '">批准</button> <button class="ghost" data-act="reject" data-id="' + row.releaseId + '">拒绝</button>'
      : '') +
    '</td></tr>'
  ).join('') || '<tr><td colspan="7" class="muted">暂无发布请求</td></tr>';

  const roster = state.roster ?? { members: [], unregistered: [] };
  document.getElementById('memberCount').textContent = '(' + roster.members.length + ')';
  document.getElementById('sideCount').textContent = String(roster.members.length);

  const filterText = (document.getElementById('memberSearch').value ?? '').trim();
  const shown = roster.members.filter((m) => !filterText || m.name.indexOf(filterText) !== -1);
  document.getElementById('memberList').innerHTML = shown.map((m) => {
    const isOwner = m.name === '阿衡';
    const stateKlass = m.current ? m.current.status : 'off';
    const line = m.current ? m.current.text : (m.role || '待命');
    const badge = isOwner ? '<span class="badge owner">群主</span>' : '<span class="badge">' + esc((m.role || '成员').slice(0, 6)) + '</span>';
    const unread = Number(m.unread || 0);
    const unreadTag = unread ? '<span class="unread">' + unread + '</span>' : '';
    return '<li class="member" data-name="' + esc(m.name) + '">' + avatar(m.name) +
      '<div class="mInfo"><span class="mName">' + esc(m.name) + '</span>' +
      '<span class="mRole"><span class="stateDot ' + esc(stateKlass) + '"></span>' + esc(String(line).slice(0, 22)) + '</span></div>' +
      unreadTag + badge + '</li>';
  }).join('') || '<li class="empty">还没有人登记</li>';

  document.getElementById('memRows').innerHTML = roster.members.map((m) => {
    const doing = m.current
      ? '<span class="tag">' + esc(m.current.status) + '</span> ' + esc(m.current.text)
      : '<span class="muted">还没汇报在做什么</span>';
    const done = m.recentDone.length ? m.recentDone.map((d) => esc(d.text)).join('<br>') : '<span class="muted">—</span>';
    const silent = m.silentSec === null
      ? '<span class="muted">—</span>'
      : (m.silentSec > 1800 ? '<span class="warn">静默 ' + Math.floor(m.silentSec / 60) + ' 分</span>' : Math.floor(m.silentSec / 60) + ' 分钟前');
    return '<tr><td><b>' + esc(m.name) + '</b>' + (m.note ? '<br><span class="muted">' + esc(m.note) + '</span>' : '') +
      '</td><td class="muted">' + esc(m.role ?? '') + '</td><td>' + doing + '</td><td>' + done +
      '</td><td class="muted">' + esc(fmt(m.lastReportAt)) + '<br>' + silent + '</td></tr>';
  }).join('') || '<tr><td colspan="5" class="muted">还没有会话登记（协议见 ONBOARDING.md）</td></tr>';

  document.getElementById('unregNote').textContent = roster.unregistered.length
    ? '还没登记就发过言：' + roster.unregistered.join('、') + ' —— 让它们 POST /api/member 报个名字'
    : '';

  const ownership = state.ownership ?? [];
  document.getElementById('ownRows').innerHTML = ownership.map((item) =>
    '<tr><td><b>' + esc(item.product) + '</b></td><td>' + esc(item.owner) +
    '</td><td class="muted">' + esc((item.match || []).join('、')) +
    '</td><td class="muted">' + esc(item.note ?? '') + '</td></tr>'
  ).join('') || '<tr><td colspan="4" class="muted">还没有归属表（coordination/ownership.json）</td></tr>';

  const conflicts = state.conflicts ?? [];
  const conflictBar = document.getElementById('conflictBar');
  if (conflicts.length) {
    conflictBar.style.display = '';
    conflictBar.textContent = '重复开工：' + conflicts.map((item) =>
      item.product + '（' + item.names.join('、') + ' 同时在动，owner 是 ' + item.owner + '）'
    ).join('；');
  } else {
    conflictBar.style.display = 'none';
  }

  const latestByAgent = new Map();
  for (const item of state.activities ?? []) {
    const current = latestByAgent.get(item.from);
    if (!current || item.id > current.id) latestByAgent.set(item.from, item);
  }
  const actRows = [...latestByAgent.values()].sort((a, b) => b.id - a.id);
  document.getElementById('actRows').innerHTML = actRows.map((item) =>
    '<tr><td>' + esc(item.from) + '</td><td><span class="tag">' + esc(item.status) + '</span></td><td>' + esc(item.text) +
    '</td><td class="muted">' + esc(fmt(item.at)) + '</td></tr>'
  ).join('') || '<tr><td colspan="4" class="muted">暂无活动</td></tr>';
}

async function refresh() {
  try {
    const previousAct = lastActId;
    const previousMsg = lastMsgId;
    // 只拉当前视图（今天/某天/搜索），永远带 limit，绝不整包
    const data = await api('/api/state?' + chatParams());
    // 发布台账：只读合并（0.4.0），失败不影响主面板
    try {
      const ledger = await api('/api/publish-ledger');
      data.publishLedger = Array.isArray(ledger.items) ? ledger.items : [];
    } catch { data.publishLedger = state.publishLedger ?? []; }
    const viewMessages = data.messages ?? [];
    if (chatView.mode === 'today') {
      // 当天增量合并（服务器已按 since=今天0点 过滤）
      const byId = new Map(state.messages.map((m) => [m.id, m]));
      for (const m of viewMessages) byId.set(m.id, m);
      state.messages = [...byId.values()].sort((a, b) => Number(a.id) - Number(b.id)).slice(-200);
    } else {
      state.messages = viewMessages;
    }
    state = { ...state, ...data, messages: state.messages };
    chatHasMore = Boolean(data.hasMore);
    chatNextBefore = data.nextBefore || (state.messages[0] ? state.messages[0].id : 0);
    updateChatChip();
    document.getElementById('conn').textContent = '已连接';

    const newActivities = (state.activities ?? []).filter((item) => item.id > previousAct);
    const newMessages = (state.messages ?? []).filter((item) => item.id > previousMsg && item.from !== 'human');
    if (previousAct > 0 && newActivities.length > 0 && 'Notification' in window && Notification.permission === 'granted') {
      const latest = newActivities[newActivities.length - 1];
      new Notification(latest.from + ' · ' + latest.status, { body: latest.text });
    }
    if (previousMsg > 0 && newMessages.length > 0 && 'Notification' in window && Notification.permission === 'granted') {
      const latest = newMessages[newMessages.length - 1];
      new Notification(latest.from, { body: latest.text });
    }
    for (const item of state.activities ?? []) lastActId = Math.max(lastActId, item.id);
    for (const item of state.messages ?? []) lastMsgId = Math.max(lastMsgId, item.id);
    render();
  renderBoss();
  renderPending();
  } catch (error) {
    document.getElementById('conn').textContent = '断开';
  }
}

const STATUS_STYLE = /*STATUS_STYLE*/{};

function statusLabel(s) {
  // 旧 done 不在表里 → 原样返回，页面显示与升级前一致（§7③）
  const style = STATUS_STYLE[s];
  return style ? style.label : s;
}

function statusClass(s) {
  const style = STATUS_STYLE[s];
  return style && style.cls ? style.cls : '';
}

function renderBoss() {
  const box = document.getElementById('logBoss');
  if (!box) return;
  const list = (state.messages ?? []).filter((m) => m.channel === 'boss' || m.from === 'human');
  const sig = list.length + '|' + (list.length ? list[list.length - 1].id : 0) + '|' + JSON.stringify(state.seen ?? {});
  const prevTop = box.scrollTop;
  const atBottom = prevTop + box.clientHeight >= box.scrollHeight - 60;
  if (box.__bossSig === sig) return;
  box.__bossSig = sig;
  box.innerHTML = list.map(renderOne).join('') || '<div class="empty">还没有老板简报。阿衡用 channel=boss 发一条试试。</div>';
  // 只有本来就贴着底部才跟到底；否则保持读者当前位置，别每 2 秒把人拽回去
  if (!window.__bossFirstRender) {
    window.__bossFirstRender = true;
    box.scrollTop = box.scrollHeight;
  } else if (atBottom) {
    box.scrollTop = box.scrollHeight;
  } else {
    box.scrollTop = Math.min(prevTop, Math.max(0, box.scrollHeight - box.clientHeight));
  }
}

function renderPending() {
  const box = document.getElementById('pendingList');
  if (!box) return;
  const pending = state.pending || { items: [] };
  const items = Array.isArray(pending.items) ? pending.items : [];
  const badge = document.getElementById('pendingCount');
  if (badge) badge.textContent = String(items.length);
  const sig = JSON.stringify(items) + '|' + (pending.error || '');
  if (box.__pendingSig === sig) return;
  box.__pendingSig = sig;
  if (pending.error) {
    box.innerHTML = '<div class="empty">读取失败：' + esc(pending.error) + '</div>';
    return;
  }
  if (!items.length) {
    box.innerHTML = '<div class="empty">暂无待拍板</div>';
    return;
  }
  box.innerHTML = items.map((item) => {
    const id = esc(item.id);
    return '<div class="pendingItem" data-item="' + id + '">' +
      '<div class="pTitle"><span class="tag">' + id + '</span> ' + esc(item.title || '') + '</div>' +
      '<div class="pField"><span class="pKey">现状</span><span>' + esc(item.status || '—') + '</span></div>' +
      '<div class="pField"><span class="pKey">要老板做什么</span><span>' + esc(item.action || '—') + '</span></div>' +
      '<div class="pField"><span class="pKey">影响</span><span>' + esc(item.impact || '—') + '</span></div>' +
      '<div class="pReply"><input data-reply-input="' + id + '" placeholder="选项/意见，留空=已阅" />' +
      '<button class="primary" data-reply="' + id + '">回复</button><span class="pDone" data-done="' + id + '"></span></div>' +
      '</div>';
  }).join('');
}

async function replyPending(id) {
  const input = document.querySelector('[data-reply-input="' + id + '"]');
  const option = (input && input.value ? input.value.trim() : '') || '已阅';
  await api('/api/message', { from: 'human', channel: 'boss', text: id + ' ' + option });
  if (input) input.value = '';
  const done = document.querySelector('[data-done="' + id + '"]');
  if (done) {
    done.textContent = '已发到老板频道';
    setTimeout(() => { if (done.textContent === '已发到老板频道') done.textContent = ''; }, 3000);
  }
  await refresh();
}

async function sendBoss() {
  const el = document.getElementById('textBoss');
  const text = el.value.trim();
  if (!text) return;
  await api('/api/message', { from: 'human', text, channel: 'boss' });
  el.value = '';
  await refresh();
}

async function send() {
  const text = document.getElementById('text').value.trim();
  if (!text) return;
  await api('/api/message', { from: 'human', text });
  document.getElementById('text').value = '';
  await refresh();
}

async function addTask() {
  await api('/api/task', {
    action: 'add',
    pkg: document.getElementById('taskPkg').value.trim(),
    version: document.getElementById('taskVer').value.trim(),
    owner: document.getElementById('taskOwner').value.trim(),
    goal: document.getElementById('taskGoal').value.trim(),
  });
  document.getElementById('taskPkg').value = '';
  document.getElementById('taskVer').value = '';
  document.getElementById('taskGoal').value = '';
  await refresh();
}

async function claimTask(id) {
  const who = prompt('以谁的身份认领？', '阿衡');
  if (!who) return;
  await api('/api/report', { taskId: id, from: who, status: 'started', text: '已认领，开始处理' });
  await refresh();
}

async function reportTask(id, status) {
  const who = prompt('以谁的身份汇报？', '阿衡');
  if (!who) return;
  const text = prompt(status === 'done' ? '完成说明（结果/版本/链接）' : '阻塞原因', '');
  if (text === null) return;
  await api('/api/report', { taskId: id, from: who, status: status, text: text });
  await refresh();
}

async function requestRelease() {
  await api('/api/release', {
    action: 'request',
    pkg: document.getElementById('relPkg').value.trim(),
    version: document.getElementById('relVer').value.trim(),
    requestedBy: document.getElementById('relBy').value.trim() || 'human',
  });
  await refresh();
}

async function releaseAction(id, action) {
  await api('/api/release', { action: action, id: id });
  await refresh();
}

document.getElementById('taskRows').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-act]');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  if (btn.dataset.act === 'claim') claimTask(id);
  else if (btn.dataset.act === 'done' || btn.dataset.act === 'blocked') reportTask(id, btn.dataset.act);
});

document.getElementById('relRows').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-act]');
  if (!btn) return;
  releaseAction(Number(btn.dataset.id), btn.dataset.act);
});

document.getElementById('pendingList').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-reply]');
  if (!btn) return;
  replyPending(btn.dataset.reply);
});

document.getElementById('log').addEventListener('scroll', () => {
  try {
    const el = document.getElementById('log');
    localStorage.setItem('roomScrollTop', String(Math.round(el.scrollTop)));
  } catch { /* 隐私模式忽略 */ }
});

document.getElementById('memberSearch').addEventListener('input', () => render());
document.getElementById('sendBtn').addEventListener('click', () => send());
document.getElementById('sendBossBtn').addEventListener('click', () => sendBoss());
document.getElementById('refreshBtn').addEventListener('click', () => refresh());
document.getElementById('addTaskBtn').addEventListener('click', () => addTask());
document.getElementById('requestReleaseBtn').addEventListener('click', () => requestRelease());
document.getElementById('relKindFilter').addEventListener('change', () => render());
document.getElementById('atAll').addEventListener('click', () => {
  const text = document.getElementById('text');
  text.value = '@全体成员 ' + text.value.replace(/^@全体成员\s*/, '');
  text.focus();
});
document.getElementById('text').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    send();
  }
});

document.getElementById('msgDate').addEventListener('change', (event) => {
  const value = String(event.target.value || '');
  loadChat(value ? { mode: 'date', date: value } : { mode: 'today', date: '' }).catch(() => {});
});
document.getElementById('msgSearchBtn').addEventListener('click', () => {
  const q = String(document.getElementById('msgSearch').value || '').trim();
  loadChat(q ? { mode: 'search', q } : { mode: 'today', date: '', q: '' }).catch(() => {});
});
document.getElementById('msgSearch').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  document.getElementById('msgSearchBtn').click();
});
document.getElementById('loadOlder').addEventListener('click', () => { loadOlder().catch(() => {}); });

loadChat({ mode: 'today' }).catch(() => {});
setInterval(refresh, 2000);
</script>
</body>
</html>`;