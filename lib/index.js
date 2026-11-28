/**
 * dsh-team-room —— 协作室插件
 * 挂到 DSH 自己的 webServer：kind='prefix' path='/team-room'
 * /team-room/           协作室页面
 * /team-room/api/*      与旧 server.mjs 的 /api/* 一一对应
 */
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

import { configure, handle, pageInfo } from './legacy-room.mjs';
import { handleFetch, PREFIX } from './adapt.mjs';
import { localGuard } from './guard.mjs';
import { startLegacy } from './legacy.mjs';
import { loadSkill } from './skill.mjs';

export const name = 'dsh-team-room';
export const inject = ['webServer', 'workingDirectory'];

const HOME = process.env.DSH_HOME || join(homedir(), '.dsh');

/** 基准目录：DSH 工作区根（不随 cwd 变），取不到才退回 $DSH_HOME */
export function baseDir(ctx) {
  try {
    const wd = ctx?.get?.('workingDirectory') ?? ctx?.workingDirectory;
    if (wd?.defaultDirectory) return wd.defaultDirectory;
  } catch {
    /* 服务暂不可用就走兜底 */
  }
  return HOME;
}

/** 状态目录顺序（包内零绝对路径）：
 *   1. config.coordinationDir（相对路径按工作区基准拼；绝对路径只允许由 profile/运行时给）
 *   2. env TEAM_ROOM_DIR
 *   3. <工作区>/coordination —— 默认直接命中已有 state.json，迁移不新建第二份
 *   4. $DSH_HOME/coordination（兜底并警告）
 */
export function resolveDir(ctx, config) {
  const base = baseDir(ctx);
  const pick = (value) => {
    if (!value) return null;
    return isAbsolute(value) ? value : join(base, value);
  };

  const configured = pick(config?.coordinationDir);
  if (configured) return configured;

  const fromEnv = pick(process.env.TEAM_ROOM_DIR);
  if (fromEnv) return fromEnv;

  const workspaceCoordination = join(base, 'coordination');
  if (existsSync(join(workspaceCoordination, 'state.json'))) return workspaceCoordination;

  const homeCoordination = join(HOME, 'coordination');
  console.warn('[team-room] 工作区里没有 coordination/state.json，回退到 ' + homeCoordination +
    '（这会新建一份状态；若要沿用原协作室，请把 coordinationDir 指向它）');
  return homeCoordination;
}

// 鉴权：只拦非本机（local-guard）。不再用 requestRejection ——
// 它会连 agent 的本地 curl 一起挡掉（上窗口就是因为这个把房间废掉的）。

export function apply(ctx, config) {
  const dir = resolveDir(ctx, config);
  mkdirSync(dir, { recursive: true });
  const info = configure({ host: '127.0.0.1', port: 0, dir });
  const page = pageInfo();
  console.log('[team-room] state -> ' + info.stateFile);
  console.log('[team-room] page inline script ok: ' + page.ok + ' (' + page.bytes + ' bytes)');

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    resource: async (request) => {
      const denied = localGuard(request);
      if (denied) return denied;
      return handleFetch(request);
    },
  }));

  // 兼容监听：固定 127.0.0.1:3099，桥 / 脚本 / 快捷方式都指这里，DSH 端口变了也不影响
  ctx.effect(() => {
    const server = startLegacy({
      port: Number(config?.legacyPort ?? 3099),
      handler: (req, res) => {
        const denied = localGuard(req);
        if (denied) {
          res.writeHead(denied.status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'only local requests are allowed' }));
          return undefined;
        }
        return handle(req, res);
      },
    });
    return () => { try { server?.close(); } catch { /* closed */ } };
  });

  // 随包技能：team-coordination（验收项：装好后技能目录能看到它）
  try {
    const skill = loadSkill();
    const skills = ctx.get('skills');
    if (skills) {
      ctx.effect(() => skills.register(skill));
      console.log('[team-room] skill registered: ' + skill.name + ' (' + skill.content.length + ' chars)');
    } else {
      console.warn('[team-room] skills 服务不可用，跳过技能注册');
    }
  } catch (error) {
    console.warn('[team-room] 技能注册失败：' + error);
  }
}