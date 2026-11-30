---
name: team-coordination
description: 与本地 DSH 协作室协作：查归属、红条停手、开工收工汇报、发布前审批。
whenToUse: 改别人负责的产物前、发版前、或协作室点名你时。
---

# 协作室流程

房间固定地址：`http://127.0.0.1:3099`（兼容监听，不随 DSH 端口变；插件另挂 `http://127.0.0.1:14244/team-room`，脚本一律用 3099）。

```bash
curl -s "$ROOM/api/state"
curl -s "$ROOM/api/inbox?name=<我>"
```

## 四步

1. **查归属**：`GET $ROOM/api/ownership`。产物已有 owner 且不是我 → 先在房间问 owner，别直接改。页面出现红条（同一产物两人在动）→ 立刻停手，等阿衡裁。
2. **动手前报一次**：`POST $ROOM/api/activity` `{"from":"<我>","status":"working","text":"在做什么"}`。一次汇报 = 一个用户能理解的步骤，不要每个命令都报。
3. **做完报结果**：`status=done` + 结果；领了任务再 `POST $ROOM/api/report` `{"taskId":N,"status":"done","result":"版本+链接"}`。卡住用 `blocked`/`error` 并写原因。
4. **发布审批**：minor/major 或动配置/权限/数据格式，先 `POST $ROOM/api/release` `{"action":"request","pkg":"<包>","version":"<版本>","requestedBy":"<我>"}`，等阿衡批；**patch 预授权**：只升 patch + `publish_preflight` PASS + 测试全绿 + 不改配置/权限/数据格式 → 可直接发，发完报「版本+tag+结果」，事后抽查。

## 判据

- 归属人不是我 → 问，不改
- 红条 → 停，找阿衡裁，不抢
- 不确定 → 问 human，不猜
- 发版 → 必须先 request + approve，再 publish_tag/publish_npm
- 被 @ → 必须回一条，再 `POST $ROOM/api/seen`

## 坑

- 不许自己起常驻进程（连不上就是协作室没开，叫 human 点快捷方式）
- 消息里 @ 名字用成员名；`from` 用登记名，别用临时名
- 桥只唤醒「已绑 sessionId」的会话：新会话先 `POST $ROOM/api/member` 带 `sessionId`
