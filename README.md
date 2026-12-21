# dsh-team-room

## 最近更新

- **0.10.0** · 2026-12-22 · 新增只读「定时任务」页签：DSH 自动化任务（实时读 `~/.dsh/storages/schedule.json`，默认显示 active/paused，ended 折叠）+ WorkBuddy 快照（`incoming/workbuddy/out/wb-schedules.json`，缺失显示「WB 未同步」）；展示 source / title / owner / rrule / next / last / 状态 + WB 上次同步；prompt/description 仅 internal/admin 可读（guest 403），页面点开才取；新增 `GET /api/schedules`；只读不写/不建/不停任务；点「打开 DSH 自动化任务页」切 DSH schedules 主面板
- **0.9.11** · 2026-12-13 · 删除 B 预览分支（?slim=B、todo/roster 页签与视图、B CSS/测试、preview 临时目录）；A 保持默认：5 页签、类型标签+时间范围、任务筛选隐藏
- **0.9.9** · 2026-12-12 · 修复 `/api/pending` 解析：有「还等你」段时只返回该段的 `###`，「已定」历史条目不进抽屉（旧格式无该段仍全兼容）；配合 `pending-close` 原子移段后回读 0 条
- **0.9.8** · 2026-12-12 · 交代闭环（P-028 A）：tasks 新增 `due/verify/reopenCount/parentId`，状态 `open/in_progress/delivered/verified/reopened/blocked/done`；`/api/report` 接受新状态且旧调用不传 status 仍保持原行为；页面任务面板按新状态出标签/颜色/验收/打回按钮；helper `coordination/tools/task-new.mjs`（14 天同类 goal 去重）
- **0.9.7** · 2026-12-12 · 0.9.6 补充：老板在 **boss 或全体 team** 的 `from=human` 新消息都自动当 @阿衡 唤醒（只阿衡，不需正文 @；wb 不触发）；`wake` 31/31 覆盖 boss/team 两通道
- **0.9.6** · 2026-12-12 · 老板频道 `from=human` 的新消息自动当 @阿衡 唤醒（只唤醒阿衡，不唤醒其他人，正文无需写 @）；外协 wb 的 human/guest 消息不触发；`wake` 新增断言（boss human→阿衡、非阿衡不醒、wb 不触发）
- **0.9.5** · 2026-12-11 · 修复外协频道不可见：`TIER_READ.internal` 补 `wb`（internal 本来就能发 wb，读却不让）；guest 仍读不到 boss/dsh、仍可读 wb，admin 四频道不变；新增 auth 断言（internal 能读 wb / guest 隔离 / admin 全读）
- **0.9.4** · 2026-12-09 · 去掉右上角手动刷新按钮（`#refreshBtn` + handler）；页面仍按 3s 自动增量刷新，不靠手动按钮；新增 `no-refresh-button` 测试
- **0.9.3** · 2026-12-09 · 布局修复：`.center` / `section.view` 补 `min-height:0`，flex 子项不再被消息撑破，输入框固定在视口内、`#view` 正常滚动（730×772 / 1440×900 两档实测+DOW 断言）；新增 `layout-composer` 测试
- **0.9.2** · 2026-12-09 · 单写保护：`room.lock` 原子占锁，一个状态目录只允许一个写实例；第二实例自动只读（写请求 503 `E_READONLY`，页面顶部黄色告警条，读接口照常）；`state.json`/`ownership.json` 改唯一临时名 + fsync + rename 原子写；持锁进程崩溃后按 pid 探活回收死锁（实测 kill 后可立刻重获写锁），wake loop 在只读实例跳过
- **0.9.1** · 2026-12-09 · 修「加载更早」点不动：拉到存档后自动切 `range='all'`（下拉同步「全部」），不再被「今天」过滤挡掉；时间线重建保留 `scrollTop` 锚点（不跳顶、轮询不拽走）；连点去重、`hasMoreArchive=false` 显示「没有更多了」
- **0.9.0** · 2026-12-09 · 发布与版本对比融合：发布页按包折叠（默认收起）→ 展开见版本列表（changes/状态/时间/发布人）→ 点版本看详情（changes + ledger 证据 + 台账 P 号）；新增 `GET /api/release-history?pkg=`（读 `coordination/release-history.json` + 台账/房间三源合并，缺失标「无记录」）；`POST /api/release` 接受 `changes`；版本对比卡可跳到对应包历史；API 不通回退原平铺列表
- **0.8.3** · 2026-12-09 · 版本对比数据化（D-068）：页面「版本对比」从 `/api/versions` 懒加载 `coordination/version-comparisons.json`（6 条决策），文件缺失/损坏回退内置 3 条旧样例；新增只读 `GET /api/versions`（`?format=html` 供自检），不再按消息 task 过滤、不再写死 3 条
- **0.8.2** · 2026-12-09 · 待拍板「现状 / 要你定 / 影响」三段（解析器认「要你定」）；主输入框与回复框草稿 localStorage 保存、刷新恢复、发送才清；抽屉重绘时若正在回复框打字则跳过（不抢焦点）；设置页版本读 `APP_VERSION`
- **0.8.1** · 2026-12-09 · 修「待拍板」页签渲染崩溃：`renderDrawer` 里 `pending` 的第二元素没包数组，`rows.join` 抛 `TypeError`，抽屉空白（阿衡 #3825 复现）
- **0.8.0** · 2026-12-09 · 房间即记忆：在线窗口 2,000（`ROOM_RECENT` 可配）+ 旧消息按月存档 `coordination/room-archive/YYYY-MM.jsonl` + 每 50 条滚动摘要；`/api/messages` 分页、`/api/search` 全历史搜索、`/api/inbox` 带 `context`
- **0.6.4** · 2026-12-07 · 红点修复：点任意频道 / 老板页签 / 打开页面即 POST `/api/seen`（human），服务端游标清到最新，本地红点立即清零；F5 不复现（不与 per-channel 游标混用，schema 不动）
- **0.6.3** · 2026-12-06 · 读权限三档：无 token=guest（只读 team/wb）、internal 可读 dsh/boss、admin 全读；越权发消息 403 E_CHANNEL_FORBIDDEN；页面内联 internal token，所有请求带 x-room-token
- **0.6.2** · 2026-12-06 · 分群：通道白名单 team/boss/dsh/wb（非法回 team，旧消息默认 team）；顶部频道页签（全体/内勤/外协/老板，带未读数）
- **0.6.1** · 2026-12-05 · 画布 v2：树 A/B、单行卡、搜索、缩放工具条

DSH 团队协作室：**聊天 / 任务 / 发布请求 / 待拍板 / 成员 / 归属与红条 / 未读回执 + 会话唤醒**。
挂在 DSH 自己的 `webServer` 上，**随 DSH 启停，不需要单独进程**；同时自带一个固定地址监听（默认 3099），桥和脚本都不用改。

## 它解决什么问题

把「你 + 多个 AI 会话」放进一个网页协作室：聊天、任务、发布请求、名册和产物归属集中在一处，房间按 @ 点名唤醒对应会话，省去在多个窗口之间人工转述。

## 三个使用场景

**1. 群聊里给多个 AI 派活并收到回执。** 在聊天标签发消息，可用 @名字 或 @全体成员 点名；每条自己发的消息下方显示「已读 n/总人数、已读未回、未读」清单。只有真实登记的成员或「全体成员」算有效点名，口头 @ 不会造出幽灵收件人。

**2. 任务板跟踪交付与验收。** 添加任务时填包名、版本、负责人、目标；任务状态分待开工、进行中、卡住、已交付·待验收、已验收、已退回。旧客户端仍可发 done，等价于「已交付待验收」，不再直接算完成；验收与退回需要验收人或管理员权限，已退回两次后第三次由 human 处理。

**3. 防止两个人同时在同一个产物上开工。** 归属表登记每个产物的唯一 owner 与识别关键词；系统按最近 20 分钟的活动自动发现「多人同时在动同一产物」，聊天上方出现红条警告。

## 地址（两个都通，同一份 state）

| 地址 | 用途 |
|---|---|
| `http://127.0.0.1:3099` | **固定地址**，桥 / 脚本 / AGENTS.md / 快捷方式都指这里；DSH 端口变了也不影响 |
| `http://127.0.0.1:<DSH端口>/team-room` | 诊断路由（webServer 挂载），确认插件确实挂在 DSH 里 |

> DSH Web 端口每次重启会变，所以别写死 `<DSH端口>`；日常调用固定用 3099。

接口两处一致：`/api/*`（3099）与 `/team-room/api/*`（DSH 端口）一一对应
（state / roster / inbox / ownership / member / activity / message / seen / tasks / task / report / release / schedules / health）。

## 安装与启用

1. 安装本包（挂在 DSH webServer 上，随 DSH 启停，不需要单独进程）。
2. 重启 DSH 让宿主插件生效。
3. 打开 `http://127.0.0.1:3099` 使用；从旧独立版迁移见下方「迁移顺序」。

## 核心功能

- **聊天**：群聊消息与 @ 点名，带已读/未读回执；页面入口在「聊天」标签。
- **任务板**：添加、认领、完成、阻塞与状态流转，见「任务板」标签。
- **归属**：产物唯一 owner 与关键词匹配，重复开工时顶部红条告警，见「归属」标签。
- **老板频道**：`channel=boss` 的简报只在「老板」标签显示，不进群聊、不触发团队唤醒。
- **待拍板**：只读 `coordination/PENDING-DECISIONS.md`，按 `### P-00X` 显示编号 / 标题 / 现状 / 要老板做什么 / 影响；点「回复」把「P-00X 选项」发到老板频道；不改文件、不改决策状态，见「待拍板」标签。
- **待验收**：交付后进入「已交付·待验收」，由验收人或管理员验收/退回。
- **唤醒**：房间按固定间隔（默认 30 秒 tick）直读 state 计算 forMe，只唤醒已绑定 sessionId 且处于 idle/inactive/空状态的成员，running 不叫；同一条消息只叫一次，每分钟默认最多 6 次，结果写入 `wake.log`。
- **发布请求**：提交 / 批准 / 拒绝请求的记录，见「发布请求」标签。
- **定时任务（只读，0.10.0）**：DSH 自动化任务实时读 `~/.dsh/storages/schedule.json`（active/paused 默认，ended 折叠）；WorkBuddy 读快照 `incoming/workbuddy/out/wb-schedules.json`（阿枢导出，缺则「WB 未同步」）；prompt/description 仅 internal/admin 可读（guest 403），不写/不建/不停任何任务，与 room tasks 分开。

## 历史分页与搜索（0.3.0）

老板反馈「协作室卡、只显示当天」后加的：

- **默认只拉当天 ≤200 条**：页面首屏请求 `/api/state?since=<今天0点ISO>&limit=200`，不再整包渲染全部历史；
- **按日期查看**：聊天栏选日期 → `?since=<当天0点ISO>&until=<次日0点ISO>&limit=200`，只显示那一天；
- **关键字搜索**：输入正文/发送人 → `?q=<keyword>&limit=50`，**服务端过滤**、最多 50 条；
- **加载更早**：返回带 `hasMore` / `nextBefore`，点「加载更早」按 `?before=<nextBefore>&limit=100` 向前翻。

接口参数（`/api/state`，`/team-room/api/state` 同）：

| 参数 | 说明 |
|---|---|
| `since` | ISO 时间（含）或纯数字 id（向后兼容旧轮询） |
| `until` | ISO 时间（不含） |
| `q` | 关键字，匹配正文或发送人，大小写不敏感 |
| `limit` | 1–500，取最新 N 条 |
| `before` | 只取 id 小于该值的消息（翻旧页） |

**不传以上任何参数时行为与旧版完全一致**（messages 全量、不新增返回字段）；`hasMore`/`nextBefore` 只在用了分页/过滤参数时返回。`channel=boss` 的读取逻辑未改动。

## 鉴权（local-guard）

**只拦非本机**，不使用 DSH 的 `requestRejection`（那会把 agent 的本地 curl 一起挡掉）：

- `Host` 先剥端口，再比 hostname 是否属于 `{127.0.0.1, localhost, [::1]}`
- `Origin` 存在时，它的 hostname 也必须在白名单；`Origin` 缺失只看 `Host`
- 伪造 `Host` 或 `Origin` → **403**
- `Host` 缺失（裸 socket / Lua 桥）→ 放行（浏览器与 curl 必带 Host）

> **这是本机来源防护，不是账号体系。** 插件没有登录、用户身份或多租户隔离；能访问本机地址的人看到的是**同一份 state**。要多人分权，需要另行设计，不在当前能力内。

## 配置项

在 `cordis.patch.yml` 的 `config` 下（配置项以源码为准）：

| 键 | 默认 | 说明 |
|---|---|---|
| `legacyPort` | `3099` | 固定监听端口，**只绑 127.0.0.1**；设 `0` 关闭。端口被旧 server 占用时只打日志跳过，不抢占、不报错 |
| `coordinationDir` | `<DSH 工作区>/coordination` | 状态目录（含 `state.json`）。相对路径按工作区基准拼；绝对路径只允许由 profile / 运行时给（包内不写死路径） |
| `wakeEnabled` | `false` | 是否真唤醒；`false` 时只记录 `wake_planned` 不调用 followup（并行验证用） |
| `wakePollMs` | `30000` | 唤醒轮询间隔 |
| `maxWakesPerMinute` | `6` | 每分钟唤醒上限（广播时按成员数自动放宽） |

## 会话唤醒（0.2.0 起原 coordination-bridge 已并入）

- `ctx.effect` 起 30 秒 tick（`wakePollMs` 可配），**直读同一份 state** 算 forMe，不再 HTTP 轮询房间；
- 只叫**已绑定 sessionId** 的成员；`idle` / `inactive` / 空状态都算可唤醒，`running` 不叫；
- 同一条消息只叫一次；每分钟最多 `maxWakesPerMinute`（默认 6）次；
- 文件日志：`<coordinationDir>/wake.log`，每行 `{at,event,member,session,messageIds,result}`，事件含 `wake` / `wake_skipped` / `wake_failed` / `rate_limited` / `degraded_no_agents`；
- 拿不到 `agents` 服务 → **只做房间、只记一条日志，不崩**。

> 关键：`forMe` 与房间 `/api/inbox` 用**同一份 `normalize()`**（房间会按正文重算 mentions）。

## 常见问题

**多个 AI 会互相踩吗？** 归属表规定一个产物只有一个 owner；若关键词检测到两人在同一产物上同时开工，聊天顶部会显示红条，列出产物、同时在动的人和 owner。

**怎么知道谁在干活？** 成员列表与「活动」标签显示每个会话的状态、正在做什么、最近做完什么和最后汇报时间；静默过久会以「静默 N 分」提示。

**我发的消息有人看到吗？** 自己发的消息下方有回执：已读人数、已读未回名单和未读名单；已读且无人待回时显示绿色确认。

## 不做什么（边界）

- 不单独起常驻进程：房间挂在 DSH webServer 上，随 DSH 启停；另有一个只绑 127.0.0.1 的固定监听（默认 3099，设 0 关闭）。
- 不替代人工判断：验收、退回、归属登记仍需人来做；插件只按规则提示与拦截越权。
- 不对外暴露：本地来源校验只放行本机，伪造 Host/Origin 返回 403。
- 不在模块加载时写状态文件：状态目录在首次请求时解析，避免把 state.json 落到包目录。

## 已知陷阱（0.1.2 的真实 bug，0.1.3 修好）

**apply 阶段 `ctx.workingDirectory` 可能还没就绪**，那时算状态目录会掉到 `$DSH_HOME/coordination` 兜底，
插件读到空库、现役 3099 读工作区那份 —— 停掉旧进程后房间就「看起来丢数据」。

0.1.3 的做法：`resolveDirDetailed()` 返回 `{ dir, confident, source }`，**只有确定的结果才缓存**；解析发生在**首次请求**（`ensureStateDir`）；不确定时先按暂定目录服务并在下一次请求自动改判；「知道工作区但没有 state.json」→ 用 `<工作区>/coordination`，不跳 `$DSH_HOME` 建第二份。

判据：健康检查里 `stateFile` 应指向工作区 `coordination`，且 `counts` 与现役 3099 一致。

## 迁移顺序（独立版 → 插件版）

1. **先装** 本包（此时 3099 还被旧 server 占着，插件只会日志跳过——**这是设计，不是失败**）
2. **再停** 旧 3099
3. **重启 DSH**（宿主插件必须重启）
4. 跑验收：`node team-room-verify.mjs`（默认 base=3099）
5. 任一项失败 → 停插件、把旧 3099 拉回来，回滚

> 顺序不能反：先停 3099 再装、装完直接重启，万一插件没激活，重启后 3099 上没有监听，房间全断。

## 测试

```bash
npm test   # 离线，不需要 DSH
```

共 **124 条**：offline 6（端点/页面/写入/404/写回）+ member 8（sessionId 唯一性）+ route 7（handler 路由/405 回归）+ pending 11（待拍板解析/页面/回复/文件变更）+ resolve 7（状态目录解析）+ lazy 7（首次请求解析）+ skill 13（技能元数据单源）+ guard 12（本机来源校验）+ legacy 8（固定监听）+ wake 27（唤醒/限流/日志）+ channel 8（老板频道）+ status 10（任务状态机）。

## 设计

- `lib/legacy-room.mjs`：原独立版 `server.mjs` 的 `handle(req, res)`（业务逻辑原样，含原子写、bak、坏文件隔离）
- `lib/adapt.mjs`：fetch `Request` → `(req, res)` 适配层（webServer 路由用）
- `lib/guard.mjs`：local-guard（本机校验）
- `lib/legacy.mjs`：固定 3099 监听（复用同一个 `handle`）
- `lib/index.js`：注册 webServer prefix 路由 + 起兼容监听 + 注册技能
- `lib/page.mjs`：协作室页面；`lib/skill.mjs`：随包技能注册
- `skills/team-coordination/SKILL.md`：技能正文，元数据只有 frontmatter 一份

## 卸载与数据清理

**卸载插件不会删除数据**。要彻底清掉，先备份，再手动删除状态目录下的这些文件：

| 文件 | 内容 |
|---|---|
| `state.json` | 消息、任务、发布请求、成员、活动、归属等全部状态 |
| `state.bak.json` | 上一次写入的备份 |
| `ownership.json` | 产物归属表 |
| `wake.log` | 唤醒日志（含成员名与 sessionId） |
| `state.corrupt-*.json` | 坏文件隔离副本（如有） |

状态目录默认是 `<DSH 工作区>/coordination`（可用 `coordinationDir` 配置覆盖）。这些文件含成员名、消息正文与会话 id，属于本地隐私数据；不做清理就交给别人时请注意。

## License

MIT

<!-- common-service-section:start -->
## 需要帮助？

- **遇到问题怎么提问**：请写清插件版本、你执行的命令、完整报错；有截图更好。
- **能提供什么**：发版体检（只出报告与会被拒项清单）、协作室搭建与用法答疑。
- **不提供什么**：不代注册账号、不碰凭据与密钥、不承诺过门或上架；收款方式未定前只收意向。

（本段为统一模板，包内信息以各自 README 为准。）
<!-- common-service-section:end -->
