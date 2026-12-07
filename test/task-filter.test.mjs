/**
 * task-filter.test.mjs — 0.7.1 任务筛选并入类型行（静态 DOM/结构断言）
 */
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../lib/home.mjs', import.meta.url), 'utf8');
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

check('左栏只留频道，不再有任务列表', !page.includes('id="filters"') && page.includes('id="leftbar"'));
check('任务下拉在类型行右侧', page.includes('class="typeright taskpick"') && page.includes('id="taskSel"'));
check('任务可搜索', page.includes('id="taskQ"') && page.includes('fillTaskSelect'));
check('未标任务可选', page.includes("'未标任务'"));
check('显示 id + 中文备注', page.includes("TASK_NOTES[value] ? ' · ' + TASK_NOTES[value]"));
check('选中任务→过滤，全部任务取消', page.includes('state.task = sel.value || null') && page.includes('<option value="">全部任务</option>'));
check('切群不清任务筛选', !page.includes('state.task = null'));
check('窄屏收成图标', page.includes('@media (max-width:900px)') && page.includes('#taskToggle') && page.includes('taskpick.open'));

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
