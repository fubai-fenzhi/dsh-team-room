/**
 * dsh-team-room —— 协作室插件
 * 挂到 DSH 自己的 webServer：kind='prefix' path='/team-room'
 * /team-room/           协作室页面
 * /team-room/api/*      与旧 server.mjs 的 /api/* 一一对应
 */
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

import { configure, handle, isReadOnly, pageInfo } from './legacy-room.mjs';
import { PREFIX } from './adapt.mjs';
import { localGuard } from './guard.mjs';
import { startLegacy } from './legacy.mjs';
import { startWakeLoop, wakeLogPath } from './wake.mjs';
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

/** 基准目录信息：workingDirectory 就绪时用它（不随 cwd 变），否则回退 $DSH_HOME 并标记为「不确定」 */
function baseDirInfo(ctx) {
  try {
    const wd = ctx?.get?.('workingDirectory') ?? ctx?.workingDirectory;
    if (wd?.defaultDirectory) return { dir: wd.defaultDirectory, ok: true };
  } catch {
    /* 服务未就绪 */
  }
  return { dir: HOME, ok: false };
}

/** 状态目录（带置信度）：
 *   1. config.coordinationDir（相对路径按工作区基准拼）
 *   2. env TEAM_ROOM_DIR
 *   3. <工作区>/coordination（有 state.json 才算确定）
 *   4. $DSH_HOME/coordination —— 只在拿不到工作区时，标记 confident:false
 *  关键：apply 阶段 workingDirectory 可能还没就绪，所以调用方必须「首次请求时再解析」。
 */
export function resolveDirDetailed(ctx, config) {
  const base = baseDirInfo(ctx);
  const pick = (value) => {
    if (!value) return null;
    return isAbsolute(value) ? value : join(base.dir, value);
  };

  const configured = pick(config?.coordinationDir);
  if (configured) return { dir: configured, confident: true, source: 'config' };

  const fromEnv = pick(process.env.TEAM_ROOM_DIR);
  if (fromEnv) return { dir: fromEnv, confident: true, source: 'env' };

  if (base.ok) {
    const ws = join(base.dir, 'coordination');
    if (existsSync(join(ws, 'state.json'))) return { dir: ws, confident: true, source: 'workspace' };
    return { dir: ws, confident: false, source: 'workspace-no-state' };
  }

  return { dir: join(HOME, 'coordination'), confident: false, source: 'home-fallback' };
}

export function resolveDir(ctx, config) {
  return resolveDirDetailed(ctx, config).dir;
}

// 只在「确定」时缓存；不确定就下次请求再解析（workingDirectory 可能刚好还没就绪）
const state = { applied: null, warned: null };

/** 首次请求时调用：解析 → configure → 返回 { dir, confident, source } */
export function ensureStateDir(ctx, config) {
  const info = resolveDirDetailed(ctx, config);
  if (!info.confident && state.warned !== info.source) {
    state.warned = info.source;
    console.warn('[team-room] 状态目录未确定（' + info.source + '）→ 用 ' + info.dir +
      '；拿到 workingDirectory 后会自动改判，不会在这里定死');
  }
  if (state.applied !== info.dir) {
    configure({ dir: info.dir });
    state.applied = info.dir;
    console.log('[team-room] state -> ' + info.dir + '（' + info.source + (info.confident ? '' : '，暂定') + '）');
  }
  return info;
}

export function apply(ctx, config) {
  // 注意：这里不解析状态目录！apply 阶段 workingDirectory 可能还没就绪，
  // 提前算会掉到 $DSH_HOME 兜底、把新库指错（0.1.2 的真实 bug）。
  const initial = resolveDirDetailed(ctx, config);
  console.log('[team-room] apply: 状态目录先记 ' + initial.dir + '（' + initial.source +
    (initial.confident ? '' : '，暂定，首次请求时再确认') + '）');
  const page = pageInfo();
  console.log('[team-room] page inline script ok: ' + page.ok + ' (' + page.bytes + ' bytes)');

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    // 用 handler（node 原始 req/res）而不是 resource：
    // 宿主 webServer 的 resource 路由只放行 GET/HEAD，其他方法直接 405（Allow: GET, HEAD）；
    // 面板要发消息 / 报活动 / 登记成员（POST），所以必须走 handler。
    // handler 与 3099 兼容监听共用同一个 handle()，两条入口行为一致。
    handler: async (request, response) => {
      const denied = localGuard(request);
      if (denied) {
        const body = await denied.text();
        response.writeHead(denied.status, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(body);
        return;
      }
      // webServer 传进来的是 /team-room/api/*，handle() 认的是 /api/*；去掉前缀再交给它
      const url = new URL(request.url ?? '/', 'http://team-room.local');
      const pathname = url.pathname === PREFIX
        ? '/'
        : url.pathname.startsWith(PREFIX + '/')
          ? url.pathname.slice(PREFIX.length)
          : url.pathname;
      request.url = pathname + url.search;
      // 旧 resource 路由支持 HEAD；node:http 对 HEAD 会自动不发 body，这里按 GET 处理保持兼容
      if (request.method === 'HEAD') request.method = 'GET';
      ensureStateDir(ctx, config);
      return handle(request, response);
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
        ensureStateDir(ctx, config);
        return handle(req, res);
      },
    });
    return () => { try { server?.close(); } catch { /* closed */ } };
  });

  // 唤醒循环（0.2.0：桥并进来了）——直读同一份 state，不再 HTTP 轮询房间
  ctx.effect(() => {
    const dir = ensureStateDir(ctx, config).dir;
    if (isReadOnly()) {
      console.warn('[team-room] 只读模式：跳过 wake loop（另一个实例持写锁）');
      return () => {};
    }
    const loop = startWakeLoop({
      ctx,
      stateFile: join(dir, 'state.json'),
      logFile: wakeLogPath(dir),
      pollMs: Number(config?.wakePollMs ?? 30000),
      maxPerMinute: Number(config?.maxWakesPerMinute ?? 6),
      room: 'http://127.0.0.1:' + Number(config?.legacyPort ?? 3099),
      // 默认 false：只记日志不真叫。桥在线期间必须保持 false，桥下线后再一次切换。
      wakeEnabled: config?.wakeEnabled === true,
    });
    console.log('[team-room] wake loop 已启动（每 ' + Number(config?.wakePollMs ?? 30000) / 1000 + 's 一次）');
    return () => { loop.stop(); console.log('[team-room] wake loop 已停止'); };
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