/**
 * dsh-team-room —— 协作室插件
 * 挂到 DSH 自己的 webServer：kind='prefix' path='/team-room'
 * /team-room/           协作室页面
 * /team-room/api/*      与旧 server.mjs 的 /api/* 一一对应
 */
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

import { configure, pageInfo } from './legacy-room.mjs';
import { handleFetch, PREFIX } from './adapt.mjs';

export const name = 'dsh-team-room';
export const inject = ['webServer', 'connection', 'workingDirectory'];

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

function rejection(ctx, request) {
  const connection = ctx.get('connection');
  if (!connection || typeof connection.requestRejection !== 'function') return null;
  try {
    return connection.requestRejection({ headers: request.headers }) ?? null;
  } catch {
    return 403;
  }
}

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
      const denied = rejection(ctx, request);
      if (denied) {
        return Response.json({ error: '请求来源校验未通过' }, { status: denied });
      }
      return handleFetch(request);
    },
  }));
}