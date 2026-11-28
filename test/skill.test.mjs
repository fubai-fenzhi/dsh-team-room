/**
 * skill.test.mjs —— 元数据全部来自 SKILL.md frontmatter；apply 必须真的调用 skills.register
 */
import { readFileSync, statSync } from 'node:fs';
import { loadSkill, parseFrontmatter, SKILL_FILE } from '../lib/skill.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };

const raw = readFileSync(SKILL_FILE, 'utf8');
const fm = parseFrontmatter(raw);
const size = statSync(SKILL_FILE).size;

check('SKILL.md 在包内', size > 0, size + ' bytes');
check('SKILL.md <= 3KB', size <= 3072, size + ' bytes');
check('有 frontmatter', fm.hasFrontmatter);
check('无 <dsh-port> 占位', !raw.includes('<dsh-port>'));
check('写死默认地址 14244', raw.includes('14244'));

const s = loadSkill();
check('name 来自 frontmatter', s.name === fm.fields.name, s.name);
check('description 来自 frontmatter', s.description === fm.fields.description, s.description.slice(0, 40));
check('whenToUse 来自 frontmatter', s.whenToUse === (fm.fields.whenToUse || fm.fields.description), s.whenToUse.slice(0, 30));
check('source=custom', s.source === 'custom', s.source);
check('content 是正文不含 frontmatter', !s.content.includes('description:') && s.content.includes('协作'), s.content.slice(0, 14));

// 注册接线
const { apply } = await import('../lib/index.js');
const captured = [];
const ctx = {
  get: (k) => (k === 'skills' ? { register: (x) => captured.push(x) } : undefined),
  effect: (fn) => { fn(); return () => {}; },
  webServer: { register: () => () => {} },
};
apply(ctx, { coordinationDir: process.env.TEMP });
check('apply 调用了 skills.register', captured.length === 1, 'calls=' + captured.length);
check('注册的 name 与 frontmatter 一致', captured[0]?.name === fm.fields.name, captured[0]?.name);
check('注册的 whenToUse 与 frontmatter 一致', captured[0]?.whenToUse === s.whenToUse);

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
