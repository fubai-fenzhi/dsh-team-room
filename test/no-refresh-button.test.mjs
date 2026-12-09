/**
 * no-refresh-button.test.mjs — 0.9.4：右上角手动刷新按钮已移除
 *
 * 判据：页面不再含 `refreshBtn` / `⟳`；自动刷新（3s refreshNew）仍在，不靠手动按钮。
 */
import assert from 'node:assert/strict';

import { renderHomePage } from '../lib/home.mjs';

const page = renderHomePage({});
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

check('页面无 refreshBtn', !page.includes('refreshBtn'));
check('页面无 ⟳ 图标', !page.includes('⟳'));
check('自动刷新仍在', page.includes('refreshNew') && page.includes('setInterval'));
check('页面脚本可解析', (() => { try { const parts = page.split('<script>'); new Function(parts[parts.length - 1].split('</script>')[0]); return true; } catch { return false; } })());

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
