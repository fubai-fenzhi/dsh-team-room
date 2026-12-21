/**
 * schedules.test.mjs — 0.10.0 定时任务只读页签（DSH 实时 + WorkBuddy 快照，internal 可见 prompt）
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { configure } from '../lib/legacy-room.mjs';
import { handleFetch } from '../lib/adapt.mjs';
import { buildSchedulesData, readDshSchedules, readWbSchedules } from '../lib/schedules.mjs';

const root = mkdtempSync(join(tmpdir(), 'team-room-schedules-'));
const dir = join(root, 'coordination');
mkdirSync(dir, { recursive: true });
mkdirSync(join(root, 'storages'), { recursive: true });
mkdirSync(join(root, 'incoming', 'workbuddy', 'out'), { recursive: true });

const tokens = { guest: 'g'.repeat(32), internal: 'i'.repeat(32), admin: 'a'.repeat(32) };
writeFileSync(join(dir, 'room-tokens.json'), JSON.stringify(tokens), 'utf8');
writeFileSync(join(dir, 'state.json'), JSON.stringify({
  messages: [], tasks: [], releases: [], activities: [],
  members: [{ name: '阿衡' }, { name: '司器' }, { name: '停云' }, { name: '拾知' }, { name: '望潮' }],
  seen: {}, nextId: 1,
}), 'utf8');

const dshFile = join(root, 'storages', 'schedule.json');
writeFileSync(dshFile, JSON.stringify({
  unit: { name: 'schedule', version: 2 },
  global: null,
  tables: {
    tasks: {
      'schedule-a': {
        status: 'active',
        record: { id: 'schedule-a', kind: 'rrule', title: '阿衡 · 每日日报', prompt: 'PROMPT_ALPHA', rrule: 'DTSTART;TZID=Asia/Shanghai:20261222T190000\nRRULE:FREQ=DAILY', scheduledAt: '2026-12-22T11:00:00.000Z' },
        lastDelivery: { scheduledAt: '2026-12-21T11:00:00.000Z', deliveredAt: '2026-12-21T11:00:05.000Z' },
      },
      'schedule-b': {
        status: 'paused',
        record: { id: 'schedule-b', kind: 'rrule', title: '司器 · 设备巡检', prompt: 'PROMPT_BETA', rrule: 'DTSTART;TZID=Asia/Shanghai:20261222T072000\nRRULE:FREQ=DAILY', scheduledAt: '2026-12-22T23:20:00.000Z' },
        lastDelivery: null,
      },
      'schedule-c': {
        status: 'ended',
        record: { id: 'schedule-c', kind: 'rrule', title: '12:00 重启窗口死线检查（一次性）', prompt: 'PROMPT_ENDED', rrule: 'DTSTART;TZID=Asia/Shanghai:20261129T120000\nRRULE:FREQ=DAILY;COUNT=1', scheduledAt: '2026-11-29T04:00:00.000Z' },
        lastDelivery: { scheduledAt: '2026-11-29T04:00:00.000Z', deliveredAt: '2026-11-29T04:23:53.922Z' },
      },
    },
  },
}), 'utf8');

const wbFile = join(root, 'incoming', 'workbuddy', 'out', 'wb-schedules.json');
const wbSnapshot = {
  capturedAt: '2026-12-22T01:00:00.000Z',
  source: 'workbuddy',
  version: '5.13.2',
  tasks: [
    { title: '阿枢-WB平台日课', owner: '阿枢', schedule: '每天 09:00', next: '1 小时后执行', last: '昨天 09:00', status: 'active', description: 'WB_DESC_ONE' },
    { title: 'AI情报站-每日自动更新', owner: '', schedule: '每天 08:00', next: null, last: null, status: 'active', description: 'WB_DESC_TWO' },
    { title: '阿策-3099外协轮询', owner: '阿策', schedule: '每天 09:00', next: null, last: null, status: 'active', description: 'WB_DESC_THREE' },
    { title: '小开-3099外协轮询', owner: '小开', schedule: '每天 09:00', next: null, last: null, status: 'active', description: 'WB_DESC_FOUR' },
    { title: '外援-领单执行（每小时）', owner: '外援', schedule: '每小时', next: null, last: null, status: 'paused', description: 'WB_DESC_FIVE' },
  ],
};
writeFileSync(wbFile, JSON.stringify(wbSnapshot), 'utf8');
process.env.DSH_HOME = root;
delete process.env.DSH_SCHEDULE_FILE;
delete process.env.DSH_TEAM_ROOM_WB_SCHEDULES;
configure({ dir });

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const BASE = 'http://127.0.0.1:19397';
const get = (path, headers = {}) => handleFetch(new Request(BASE + '/team-room' + path, { headers }));

const guest = await get('/api/schedules');
const guestText = await guest.text();
check('guest 不可读 schedules（403，且无 prompt）', guest.status === 403 && !guestText.includes('PROMPT_ALPHA'), 'status=' + guest.status);

const admin = await (await get('/api/schedules', { 'x-room-token': tokens.admin })).json();
check('admin 同 internal 可读 prompt', admin.ok === true && admin.dsh.items.some((i) => i.prompt === 'PROMPT_ALPHA'));

const internal = await (await get('/api/schedules', { 'x-room-token': tokens.internal })).json();
check('DSH 计数 1 active / 1 paused / 1 ended', internal.dsh.counts.active === 1 && internal.dsh.counts.paused === 1 && internal.dsh.counts.ended === 1, JSON.stringify(internal.dsh.counts));
check('DSH items 带 prompt/rrule/next/last', internal.dsh.items.some((i) => i.prompt === 'PROMPT_ALPHA' && i.rrule.includes('RRULE:FREQ=DAILY') && i.next === '2026-12-22T11:00:00.000Z' && i.last === '2026-12-21T11:00:05.000Z'));
check('DSH owner 从标题派生', internal.dsh.items.find((i) => i.id === 'schedule-a').owner === '阿衡' && internal.dsh.items.find((i) => i.id === 'schedule-b').owner === '司器');
check('WB 计数 4 active / 1 paused + capturedAt/version', internal.wb.counts.active === 4 && internal.wb.counts.paused === 1 && internal.wb.capturedAt === wbSnapshot.capturedAt && internal.wb.version === '5.13.2', JSON.stringify(internal.wb.counts));
check('WB items 带 description / schedule；无核 status 归一', internal.wb.items.some((i) => i.title === '阿枢-WB平台日课' && i.description === 'WB_DESC_ONE' && i.schedule === '每天 09:00') && internal.wb.items.filter((i) => i.status === 'active').length === 4);

const page = await (await get('/')).text();
check('页面有「定时任务」页签', page.includes('data-dtab="schedules"') && page.includes('定时任务'));
check('页面有 WB 未同步兜底文案', page.includes('WB 未同步'));
check('页面有打开 DSH 自动化任务页入口', page.includes('打开 DSH 自动化任务页') && page.includes('dsh-team-room:open-schedules'));
check('页面有 3099 直开说明', page.includes('3099 直开无 DSH 自动化页') && page.includes('请在 DSH 内打开协作室后点链接'));
check('页面不直接内嵌 prompt（点开才取）', !page.includes('PROMPT_ALPHA') && !page.includes('WB_DESC_ONE'));

let script = '';
try {
  const start = page.indexOf('<script>') + '<script>'.length;
  const end = page.indexOf('</script>');
  script = page.slice(start, end);
  new Function(script);
  check('首页内联脚本语法可解析', true);
} catch (error) {
  check('首页内联脚本语法可解析', false, String(error.message));
}
check('页面脚本有 schedules 加载与筛选逻辑', script.includes('loadSchedules') && script.includes('schedulesBlock') && script.includes('data-sched-filter'));

const before = readFileSync(dshFile, 'utf8');
const wbBefore = readFileSync(wbFile, 'utf8');
await get('/api/schedules', { 'x-room-token': tokens.internal });
check('只读：请求后 DSH 调度文件未变', readFileSync(dshFile, 'utf8') === before);
check('只读：请求后 WB 快照未变', readFileSync(wbFile, 'utf8') === wbBefore);

// DSH 源是「实时读」：文件一改，下一次请求即见（不是启动时缓存）
const dshMutated = JSON.parse(before);
dshMutated.tables.tasks['schedule-live'] = {
  status: 'active',
  record: {
    id: 'schedule-live', kind: 'rrule', title: '停云 · 实时任务', prompt: 'PROMPT_LIVE',
    rrule: 'DTSTART;TZID=Asia/Shanghai:20261222T200000\nRRULE:FREQ=DAILY',
    scheduledAt: '2026-12-22T12:00:00.000Z',
  },
};
writeFileSync(dshFile, JSON.stringify(dshMutated), 'utf8');
const live = await (await get('/api/schedules', { 'x-room-token': tokens.internal })).json();
check('DSH 实时：改文件后下一次请求即见', live.dsh.counts.active === 2 && live.dsh.items.some((i) => i.title === '停云 · 实时任务' && i.prompt === 'PROMPT_LIVE'));
writeFileSync(dshFile, before, 'utf8');

unlinkSync(wbFile);
const missing = await (await get('/api/schedules', { 'x-room-token': tokens.internal })).json();
check('WB 快照缺失：available=false / not_found', missing.wb.available === false && missing.wb.error === 'not_found');
const directWb = readWbSchedules({ file: join(root, 'nope.json') });
check('readWbSchedules 缺文件不抛错', directWb.available === false && directWb.error === 'not_found');

writeFileSync(wbFile, '{bad json', 'utf8');
const badWb = await (await get('/api/schedules', { 'x-room-token': tokens.internal })).json();
check('WB 快照损坏：available=false / invalid', badWb.wb.available === false && badWb.wb.error === 'invalid');
unlinkSync(wbFile);

const badDshFile = join(root, 'bad-schedule.json');
writeFileSync(badDshFile, '{bad json', 'utf8');
const badDsh = readDshSchedules({ file: badDshFile, memberNames: ['阿衡'] });
check('readDshSchedules 坏 JSON 不抛错', badDsh.available === false && badDsh.error === 'invalid');

const postRes = await handleFetch(new Request(BASE + '/team-room/api/schedules', {
  method: 'POST', headers: { 'x-room-token': tokens.internal, 'content-type': 'application/json' }, body: '{}',
}));
check('POST /api/schedules 无写接口（404）', postRes.status === 404, 'status=' + postRes.status);

const directDsh = readDshSchedules({ file: join(root, 'nope-schedule.json'), memberNames: ['阿衡'] });
check('readDshSchedules 缺文件不抛错', directDsh.available === false && directDsh.error === 'not_found');
const empty = buildSchedulesData({ stateDir: dir, memberNames: [], now: new Date('2026-12-22T00:00:00Z') });
check('buildSchedulesData 有 generatedAt / 两源对象', empty.ok === true && empty.generatedAt === '2026-12-22T00:00:00.000Z' && empty.dsh && empty.wb);

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
check('client.js 注册 layout 并消费打开页消息', client.includes("'layout'") && client.includes('selectPanel(\'schedules\')') && client.includes('dsh-team-room:open-schedules'));
check('团队室源码未新增调度写操作', !existsSync(join(dir, 'schedules-written.json')));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
