/**
 * skill.mjs —— 读 skills/team-coordination/SKILL.md，注册对象的所有元数据都来自 frontmatter。
 * 只有一份说法：name / description / whenToUse 都在 SKILL.md 里，这里不再硬编码一份。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILL_FILE = join(HERE, '..', 'skills', 'team-coordination', 'SKILL.md');

/** 解析 frontmatter（只支持扁平的 key: value） */
export function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { fields: {}, body: raw.trim(), hasFrontmatter: false };
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim();
  }
  return { fields, body: raw.slice(match[0].length).trim(), hasFrontmatter: true };
}

export function loadSkill() {
  const raw = readFileSync(SKILL_FILE, 'utf8');
  const { fields, body, hasFrontmatter } = parseFrontmatter(raw);
  if (!hasFrontmatter) throw new Error('SKILL.md 缺少 frontmatter');
  for (const key of ['name', 'description']) {
    if (!fields[key]) throw new Error('SKILL.md frontmatter 缺少 ' + key);
  }
  return {
    name: fields.name,
    description: fields.description,
    whenToUse: fields.whenToUse || fields.description,
    source: 'custom',
    content: body,
  };
}
