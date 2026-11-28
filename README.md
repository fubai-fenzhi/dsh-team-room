# dsh-team-room

DSH 团队协作室：**聊天 / 任务 / 发布请求 / 成员 / 归属与红条 / 未读回执**。
挂在 DSH 自己的 `webServer` 上，**随 DSH 启停，不需要单独进程、不需要快捷方式**。

## 用途

多个 DSH 会话（不同窗口/不同模型）共用一个房间：

- 谁在做什么（活动上报）、谁做完什么
- 任务板（planned / in_progress / ready / blocked / done）
- 发布请求与审批
- 归属表（一份产物只有一个 owner）+ 重复开工红条
- 未读 / @ 回执（配合 dsh-coordination-bridge 做唤醒）

## 路由

| 路径 | 说明 |
|---|---|
| `/team-room/` | 协作室页面 |
| `/team-room/api/*` | 与旧独立版 `/api/*` 一一对应（state / roster / inbox / ownership / member / activity / message / seen / tasks / task / report / release / health） |

**不占用 `/api`**：DSH 自身用 `/api` 做 RPC，本插件只用 `/team-room` 前缀。
所有请求先过 `connection.requestRejection`（Host/Origin + 浏览器鉴权），失败即 401/403，fail-closed。

## 配置项

在 `cordis.patch.yml` 的 `config` 下：

| 键 | 类型 | 说明 |
|---|---|---|
| `coordinationDir` | string | 协作室状态目录（含 `state.json`）。**必须是绝对路径**；默认 `E:\Documents\deepseek-harness\default-workspace\coordination` |

端口不用配：插件跑在 DSH 自己的端口上，访问地址就是 DSH 的地址。

## 迁移顺序（从独立版 3099 切到插件版）

1. **停** 独立实例（关掉 3099 的 node 进程 / 桌面快捷方式拉起的那个）
2. **启** 插件：把本包装进 DSH profile，重启 DSH（宿主插件，需要重启）
3. **改** 桥（dsh-coordination-bridge）的 room 配置为 `http://127.0.0.1:<DSH端口>/team-room`
   —— 桥拼的是 `/api/...`，插件剥前缀后路径不变，所以桥代码不用改
4. **验证**：`/team-room/api/state` 与旧 `/api/state` 返回结构一致；页面能加载、能发言、能看到已读回执；无身份请求被拒
5. 旧 `coordination/server.mjs` **已退役**，保留仅作参考，不再启动

> 过渡期可以先让两者并存（插件只读同一份 state.json），但**不要同时写**。

## 测试

    npm test        # 离线：直接喂 fetch Request 给适配层，用临时状态目录，不碰真实 state.json

## 设计

- `lib/legacy-room.mjs`：原独立版 `server.mjs` 的 `handle(req, res)`（业务逻辑原样保留，含原子写、bak、坏文件隔离）
- `lib/adapt.mjs`：fetch `Request` → `(req, res)` 适配器，剥 `/team-room` 前缀
- `lib/index.js`：注册单条 `prefix` 路由 + 鉴权
- 单 prefix 继承全部端点，避免逐个搬路由时漏搬

## License

MIT
