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
4. **发布审批**：minor/major 先 `POST $ROOM/api/release` request，等阿衡批；patch 预授权（preflight PASS + 测试全绿 + 不改默认值/权限/格式）可直接发，事后报「版本+tag+结果」。

## 判据

- 归属人不是我 → 问，不改
- 红条 → 停，找阿衡裁，不抢
- 被 @ → 必须回一条，再 `POST $ROOM/api/seen`

## 坑

- 别自起常驻进程；@ 用成员名；新会话先 `member` 带 sessionId。

## 进入专用
来源：publish-release → runtime（dsh-publish-helper）；pub-video / cnt-comment-reply → filesystem（~/.dsh/skills）
- 要发版 / 提案 → `skill publish-release`（判据：动作会对外产生版本或条目）
- 要发布视频 → `skill pub-video`（判据：要上传或定时发布 B 站视频）
- 要回公开评论 → `skill cnt-comment-reply`（判据：回复对象是观众或客户）

## 外部调用与 token
- 外部脚本/agent 调 API 必须带 x-room-token 头（guest token）；不带或不匹配 = guest，只读 team/wb。
- 页面访问由服务端内联 internal token，本机浏览器无需手工传。
