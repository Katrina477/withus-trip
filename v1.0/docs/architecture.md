# WithUs V1.0 实际架构

V1.0 保留 uni-app + Vue 3 前端、原有四页面、核心时间/金额算法与本地 HTTP + SQLite 后端，增量增加正式账号、旅行生命周期、成员管理与示例隔离。当前不是公网已部署服务。

## 模式与数据流

```mermaid
flowchart TD
  Entry[首次进入：昵称/目的地/邀请码] --> Formal[正式联网模式]
  Entry --> Local[本机模式]
  Entry --> Sample[双人示例]
  Formal --> Server[POST /api + SQLite]
  Formal --> Conn[services/connection.js]
  Conn --> Trip[当前旅行 connection.trip]
  Local --> Workspace[reactive workspace v3]
  Sample --> Workspace
  Trip --> State[state Proxy]
  Workspace --> State
  State --> Views[Journey / Itinerary / Wallet / Together]
  Conn --> Merge[版本冲突三方合并]
  Merge --> Server
```

- `services/connection.js`：账号会话、API、自动保存、冲突合并、保存状态。
- `services/storage.js`：本机资料、旅行列表、示例、当前旅行选择；`state` 仍用 Proxy 转发 `state.itinerary` / `state.bills`，避免重写四个业务页面。
- `components/TripEditor.vue`：创建/编辑旅行，正式与本机共用。
- `components/TripSpaces.vue`：统一的「旅游管理」面板：当前旅行信息、同步状态/立即同步/刷新、邀请码、成员入口、编辑、切换/创建、结束/重开、删除、示例载入/重置/退出。
- `components/ProfileSheet.vue`：昵称、头像、临时身份、退出当前身份。
- `components/MemberSheet.vue`：邀请码、成员列表、本机旅伴、退出/移除。
- `components/AgentSheet.vue`：规则/模型体检、逐人确认、应用/撤销、旅行建议直接发布。
- `components/Onboarding.vue`、`EmptyTrip.vue`：首次进入与无旅行状态。

## 账号与身份

服务端 `users` 保存 `{id,email,name,avatar,salt,password,guest}`。当前 UI 使用 `guest` 临时身份：输入昵称即可创建用户与会话，不需要邮箱或密码；会话令牌只存 SHA-256 哈希，并通过 HttpOnly + SameSite=Strict Cookie 交给 H5。所有旅行写入先由服务端从会话解析身份，再用 ID 校验成员/创建者/任务负责人/反馈作者，不信任前端传入的 memberId。旧的 register/login 接口保留用于兼容和历史测试，但不在当前 UI 出现。

修改昵称/头像时：

1. 更新 `users`；
2. 扫描所有旅行，更新该账号的成员快照（姓名、首字、头像、颜色）；
3. 递增旅行 version；
4. 不修改账单的 payer/participants、任务 owner、反馈 owner 等 ID 字段。

因此历史账单与债务关系不变。成员退出/移除使用 `leftAt` 保留成员对象，账单仍可引用其 ID；新成员不会进入旧账单 participants。

## 旅行与成员权限

- 任意活跃成员可编辑目的地/日期/预算。
- 仅创建者可结束、重新开启、删除旅行、移除成员。
- 任意活跃成员可编辑共享收藏/行程/账单/任务；本人点赞、本人状态、本人物任务受额外限制。
- 成员可主动退出；创建者退出时转交创建者给下一位活跃成员。
- 已结束旅行：服务端拒绝共享数据写入；前端隐藏新增/编辑入口。
- 日期缩短：若被移除日期仍有活动，或账单超出新日期范围，服务端拒绝并返回可读原因。

## 自动保存与冲突合并

正式模式编辑后 900ms 防抖自动保存。`saveTrip` 携带旅行 version；过期返回 `CONFLICT`。客户端随后：

1. 获取服务器最新旅行；
2. 以 `baseline`（上次同步快照）为共同祖先，对 `favorites / itinerary / bills / tasks / budget / statuses` 做按 id 的三方合并；
3. 双方修改不同项时合并；收藏的点赞取并集；双方修改同一项时拒绝合并；
4. 用最新 version 重试一次；仍失败则保留本地修改并显示「需要刷新」；
5. 网络失败显示「保存失败」，用户可重试。

这意味着“对方刚加入导致 version 增加”这类非冲突变更不会再让当前编辑卡住；真正冲突仍不静默覆盖。

## 时间规则与体检

`utils/schedule.js` 保留原算法：

- `minutes` 校验 HH:mm；
- 对每对活动判断 `A.start < B.end && B.start < A.end`，边界相接不算重叠；
- 交通时间与上一项结束后的空隙比较，缺口明确列出；
- 超过 5 项、累计超过 8 小时、缺午餐/休息、过早/过晚等给建议；
- 步行距离、未填交通、开放时间、实时价格列入「无法评估」。

服务端 `analyze` 在数据库事务外调用规则或可选模型，再重新校验 version 保存私有预览。报告包含当前旅行的活动、发现项、预算状态；无活动时返回明确提示。规则来源显示「规则分析（未使用模型）」，模型来源显示「真实模型分析」。模型只返回文字建议，可执行草稿仍由 `agent/Negotiation.js` 生成并校验，不能代替成员确认。

## 确认、应用与撤销

- 联网：分析预览 → 分享为待确认方案 → 每位活跃成员 `confirmProposal` → 全部确认后 `applyProposal` → 可 `undoProposal`。
- 本机/示例：只有本机用户是真实操作者，草稿的 required 收敛为当前用户，按钮标注「仅代表你」。
- 草稿保存原行程快照、revision、变更项、确认名单；行程后续变化会使草稿失效。
- 撤销只保留最近一次调整，不覆盖后续手动编辑。

## 旅行建议

- 当前 UI 使用 `publishSuggestion`：成员输入建议，确认后直接追加到共享 `proposals`，`source:"user"`，不生成草稿、不经过模型改写。
- 旧 `submitFeedback/publishFeedback` 私有草稿接口保留用于兼容和历史测试，但不再出现在当前建议入口。
- 发布后的建议对所有同行成员可见；两人旅行仍可能被推测身份。

## 示例隔离

- 正式/本机会话与示例数据分开：`workspace.trips` 与 `workspace.sample`。
- 示例载入/重置只替换 `workspace.sample`；不会写入 `workspace.trips`。
- 退出示例恢复真实旅行或首次进入页。
- 示例成员和账单不标记为真实账号/真实消费；顶部统一显示「示例旅行 · 仅保存在本机」。

## 费用算法

`utils/money.js` 未改写：

- 金额字符串 → 整数分；
- 每笔账单在 participants 间整除，余分按顺序分配；
- 付款人加总额、参与人减应摊额；
- 债权/债务按金额排序后贪心匹配转账，不保证全局最少次数，不发起支付。

编辑/删除账单后 Vue computed 自动重算。已退出成员仍参与其历史账单的余额计算。

## 存储

- 正式：SQLite `records(bucket,id,data)`，`Repository.transaction` 串行化写事务；模型调用不占用事务。
- 本机：`withus.workspace.v3` 保存资料、旅行、当前选择、示例及旧版本机建议数据；旧 v2/v1 数据迁移为真实本机旅行，不自动注入新示例。
- 服务端数据不提交仓库；`server/data/` 在 `.gitignore`。

## 未实现

uniCloud 真实部署、微信真机、真实模型密钥、支付、实时聊天、地图/预订、多智能体、OpenClaw、BYOK。详见 [V1.0 产品化交付说明](v1-productization-report.md)。
