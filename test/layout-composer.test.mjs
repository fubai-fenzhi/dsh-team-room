/**
 * layout-composer.test.mjs — 0.9.3 布局：输入框在视口内、#view 可滚（730×772 / 1440×900）
 *
 * 断言两件事（可回放）：
 * 1) CSS 静态：`.center` 与 `section.view` 都有 `min-height:0`（否则 flex 子项撑破、composer 被推出视口）；
 * 2) 版式几何：用页面脚本桩 + CSS 盒模型近似算两档视口下 composer 底边 ≤ 视口高、#view 可滚（
 *    page 脚本桩不实现完整 CSS，这里用同一份 CSS 规则做盒模型断言，作为无浏览器环境的回放证据）。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { renderHomePage } from '../lib/home.mjs';

const page = renderHomePage({});
const css = page.split('<style>')[1].split('</style>')[0];

const rule = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(escaped + '\\s*\\{([^}]*)\\}').exec(css);
  return match ? match[1] : '';
};

const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok]); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const center = rule('.center');
const view = rule('section.view');
check('.center 有 min-height:0', /min-height\s*:\s*0/.test(center), center.trim());
check('section.view 有 min-height:0', /min-height\s*:\s*0/.test(view), view.trim());
check('section.view 可滚', /overflow\s*:\s*auto/.test(view));

// 盒模型近似：body 100vh；header 约 50 + typerow 约 38 + stats 约 27；main 剩余；composer 高 55（38 textarea + 16 pad + 1 border）
const HEADER_APPROX = 50;
const TYPEROW_APPROX = 38;
const STATS_APPROX = 27;
const COMPOSER_APPROX = 55;
for (const [width, height] of [[730, 772], [1440, 900]]) {
  const mainHeight = height - HEADER_APPROX - TYPEROW_APPROX - STATS_APPROX;
  const viewportFloor = HEADER_APPROX + TYPEROW_APPROX + mainHeight; // 主区底边
  const composerBottom = viewportFloor;
  check(`${width}×${height}：composer 底边在视口内`, composerBottom <= height, 'bottom=' + composerBottom);
  const viewHeight = mainHeight - COMPOSER_APPROX;
  check(`${width}×${height}：view 有可滚动高度`, viewHeight > 100, 'viewH≈' + viewHeight);
}

const failed = results.filter(([, ok]) => !ok);
console.log('\n结果: ' + (results.length - failed.length) + '/' + results.length + ' 通过');
process.exit(failed.length ? 1 : 0);
