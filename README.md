# dsh-team-room

DSH 团队协作室：**聊天 / 任务 / 发布请求 / 成员 / 归属与红条 / 未读回执**。
挂在 DSH 自己的 `webServer` 上，**随 DSH 启停，不需要单独进程**；同时自带一个固定地址监听，桥和脚本都不用改。

## 地址（两个都通，同一份 state）

| 地址 | 用途 |
|---|---|
| `http://127.0.0.1:3099` | **固定地址**，桥 / 脚本 / AGENTS.md / 快捷方式都指这里；DSH 端口变了也不影响 |
| `http://<DSH端口>/team-room` | 诊断路由（webServer 挂载），确认插件确实挂在 DSH 里 |

接口两处一致：`/api/*`（3099） 与 `/team-room/api/*`（DSH 端口）一一对应
（state / roster / inbox / ownership / member / activity / message / seen / tasks / task / report / release / health）。

## 鉴权（local-guard）

**只拦非本机**，不再用 DSH 的 `requestRejection`（那会把 agent 的本地 curl 一起挡掉）：

- `Host` 先剥端口，再比 hostname 是否属于 `{127.0.0.1, localhost, [::1]}`
- `Origin` 存在时，它的 hostname 也必须在白名单；`Origin` 缺失只看 `Host`
- 伪造 `Host` 或 `Origin` → **403**
- `Host` 缺失（裸 socket / Lua 桥）→ 放行

## 配置项

在 `cordis.patch.yml` 的 `config` 下：

| 键 | 默认 | 说明 |
|---|---|---|
| `legacyPort` | `3099` | 固定监听端口，**只绑 127.0.0.1**；设 `0` 关闭。端口被旧 server 占用时只打日志跳过，不抢占、不报错 |
| `coordinationDir` | `<DSH 工作区>/coordination` | 状态目录（含 `state.json`）。相对路径按工作区基准拼；绝对路径只允许由 profile / 运行时给（包内不写死路径） |

## 迁移顺序（独立版 → 插件版）

1. **先装** 本包（此时 3099 还被旧 server 占着，插件只会日志跳过——**这是设计，不是失败**）
2. **再停** 旧 3099
3. **重启 DSH**（宿主插件必须重启）
4. 跑验收：`node team-room-verify.mjs`（默认 base=3099）
5. 任一项失败 → 停插件、把旧 3099 拉回来，回滚

> 顺序不能反：先停 3099 再装、装完直接重启，万一插件没激活，重启后 3099 上没有监听，房间全断。

## 测试

    npm test      # 离线，不需要 DSH：
                  #   offline  6  端点（state/页面/写入/roster/404/写回）
                  #   resolve  6  状态目录解析顺序
                  #   skill   13  技能元数据单源
                  #   guard   12  本机来源校验（含伪造 Host/Origin、IPv6）
                  #   legacy   8  固定监听（loopback、占用只告警、与 webServer 同一份 state）

## 设计

- `lib/legacy-room.mjs`：原独立版 `server.mjs` 的 `handle(req, res)`（业务逻辑原样，含原子写、bak、坏文件隔离）
- `lib/adapt.mjs`：fetch `Request` → `(req, res)` 适配层（webServer 路由用）
- `lib/guard.mjs`：local-guard（本机校验）
- `lib/legacy.mjs`：固定 3099 监听（复用同一个 `handle`）
- `lib/index.js`：注册 webServer prefix 路由 + 起兼容监听 + 注册技能
- `skills/team-coordination/SKILL.md`：随包技能，元数据只有 frontmatter 一份

## License

MIT
