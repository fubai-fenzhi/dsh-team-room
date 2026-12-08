/**
 * memory-080.test.mjs — 0.8.0 房间即记忆：三层存储 / 分页 / 搜索 / inbox context
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { configure, trimStateMessages, readArchiveMessages } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';

const dir = mkdtempSync(join(tmpdir(), 'team-room-memory-'));
const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
const messages = [];
for (let id = 1; id <= 3000; id += 1) {
  const month = id <= 1500 ? '2026-12-01' : '2026-12-08';
  messages.push({
    id,
    from: id % 3 === 0 ? '停云' : '阿衡',
    text: id === 5 ? 'ARCHIVE-ONLY 旧消息标记' : (id === 2999 ? '@听澜 请确认这一条' : '消息 ' + id),
    at: month + 'T0' + String(id % 10) + ':00:00.000Z',
    channel: 'team',
    mentions: [],
  });
}
const state = {
  messages, tasks: [], releases: [], activities: [],
  members: [{ name: '阿衡' }, { name: '听澜' }, { name: '停云' }],
  seen: { 听澜: 0 }, nextId: 3001, summaries: [],
};
configure({ dir });
const trimmed = trimStateMessages(state);
writeFileSync(join(dir, 'state.json'), JSON.stringify(state), 'utf8');

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const BASE = 'http://127.0.0.1:19394';
const get = (path) => handleFetch(new Request(BASE + '/team-room' + path, { headers: { 'x-room-token': tokens.internal } }));

check('在线窗口 2,000 / 存档 1,000', trimmed.removed === 1000 && state.messages.length === 2000 && readArchiveMessages().length === 1000, 'online=' + state.messages.length + ' archive=' + readArchiveMessages().length);
const bytes = readFileSync(join(dir, 'state.json')).length;
check('state.json ≤ 4MB', bytes <= 4 * 1024 * 1024, 'bytes=' + bytes);
check('滚动摘要非空且 ≤300 字', state.summaries.length === 20 && state.summaries.every((s) => s.length > 0 && s.length <= 300), 'summaries=' + state.summaries.length + ' last=' + state.summaries.at(-1).length);

const page1 = await (await get('/api/messages?limit=50')).json();
const page2 = await (await get('/api/messages?limit=50&before=' + page1.nextBefore)).json();
const page3 = await (await get('/api/messages?limit=50&before=' + page2.nextBefore)).json();
const ids = [page1, page2, page3].flatMap((p) => p.messages.map((m) => m.id));
const sorted = [...ids].sort((a, b) => a - b);
const unique = new Set(ids);
check('3 页分页无重叠无缺口', ids.length === 150 && unique.size === 150 && sorted.every((v, i) => v === 2851 + i), 'range=' + sorted[0] + '..' + sorted[sorted.length - 1]);

const archiveHit = await (await get('/api/search?q=ARCHIVE-ONLY&limit=10')).json();
check('搜索命中存档 source=archive', archiveHit.items.length === 1 && archiveHit.items[0].id === 5 && archiveHit.items[0].source === 'archive', JSON.stringify(archiveHit.items[0] || {}));

const inbox = await (await get('/api/inbox?name=' + encodeURIComponent('听澜'))).json();
check('inbox.context 摘要 ≤300 且非空', Boolean(inbox.context && inbox.context.summary) && inbox.context.summary.length <= 300, 'summary=' + (inbox.context && inbox.context.summary || '').slice(0, 40));
check('inbox.context @ 清单（最多 5 条）', Array.isArray(inbox.context.mentions) && inbox.context.mentions.length >= 1 && inbox.context.mentions.length <= 5 && inbox.context.unread === inbox.unreadCount, 'mentions=' + (inbox.context.mentions || []).length);

const page = await (await get('/')).text();
check('页面保留 0.7.1 三栏 + 任务下拉', page.includes('id="channels"') && page.includes('id="members"') && page.includes('id="taskSel"'));
check('页面有搜索框与加载更早', page.includes('id="searchQ"') && page.includes('loadEarlier') && page.includes('renderSearchResults'));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
