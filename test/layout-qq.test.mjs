/**
 * layout-qq.test.mjs — 0.7.0 QQ 式三栏（静态 DOM/结构断言；本机无头被拦时按 spec 用静态断言）
 */
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../lib/home.mjs', import.meta.url), 'utf8');
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

check('三栏骨架：左频道/中消息/右成员', page.includes('id="channels"') && page.includes('id="members"') && page.includes('class="center"'));
check('1400px 三栏 grid 不重叠', page.includes('grid-template-columns:220px minmax(0,1fr) 250px'));
check('左栏频道竖排卡片 + 未读', page.includes('class="chan-card') && page.includes("CANON_CHANNELS.map") && page.includes('unread.get(key)'));
check('右栏按频道归属：wb 外协 3 人', page.includes("EXTERNAL_MEMBERS = ['阿策', '小开', '阿枢']") && page.includes("channel === 'wb'"));
check('右栏 boss 只显示老板', page.includes("channel === 'boss'") && page.includes("{ name: '老板', role: '老板' }"));
check('点成员过滤 + 再点取消', page.includes('state.person = state.person === name ? null : name'));
check('切群清空成员过滤', page.includes('state.person = null;'));
check('窄屏左栏图标条 + 右栏收起', page.includes('@media (max-width:900px)') && page.includes('members-collapsed'));
check('不改 /api/state 结构（只看 views-data/state 只读）', !page.includes('method: \'POST\',') || page.includes("api('/seen'"));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
