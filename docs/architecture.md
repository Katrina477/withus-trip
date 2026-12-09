# WithUs 第二阶段：实际架构

页面与原算法保持复用，仅增加旅行空间、模拟身份和轻协商执行模块。所有持久化在同一设备，图中的“成员”不代表真实账号服务。

```mermaid
flowchart TD
  App[index/index.vue 四项导航] --> Journey[Journey.vue 旅行空间与收藏]
  App --> Itinerary[Itinerary.vue 时间轴与表单]
  App --> Wallet[Wallet.vue 账单与结算]
  App --> Together[Together.vue 成员与任务]
  Journey --> Spaces[TripSpaces.vue]
  Spaces --> Trips[data/trips.js 日期校验与旅行工厂]
  Itinerary --> Sheet[NegotiationSheet.vue]
  Together --> Sheet
  Sheet --> Rules[agent/Negotiation.js]
  Rules --> Schedule[utils/schedule.js]
  Rules --> Permission[agent/Permission.js]
  Wallet --> Money[utils/money.js]
  Together --> Member[MemberPicker.vue]
  Rules --> Store[services/storage.js 当前旅行 state]
  Trips --> Store
  Member --> Store
  Store --> Workspace[reactive workspace: trips / activeTripId / memberId]
  Workspace --> Local[uni.setStorageSync 本地持久化]
  Local --> Migration[启动读取与旧版迁移]
  Migration --> Workspace
```

## 旅行与成员

`workspace` 保存旅行数组、当前旅行 ID 和模拟成员 ID。`state` 用 Proxy 将既有 `state.itinerary` / `state.bills` 等访问转发至被选中的 reactive 旅行，保留旧页面消费方式。`watch(workspace, deep: true)` 用同步存储写入 v2 键；组件使用旅行 ID 作为 key，切换旅行会丢弃未保存的局部表单。

旧 v1 数据复制为伦敦旅行，原键不删除；默认增加泉州。重置仅替换泉州旅行，其他旅行保留。旅行字段包含预算、成员、行程二维数组、账单、收藏、任务、提案、模式和 undo。

成员切换只改变 `workspace.memberId`。任务认领和完成必须经过模态确认；仅当前认领者能完成或取消。状态按成员 ID 保存，不排名。它不是安全登录或服务端授权。

## 时间冲突

`minutes()` 校验 HH:mm 后转换为当天分钟数。对每对活动 A、B 判断：

```text
A.start < B.end 且 B.start < A.end → 重叠
```

相邻边界不算重叠，嵌套区间也会被检测。复杂度 O(n²)，本项目每天少量活动，无需复杂索引。交通按目标活动的 `travel` 字段与上一项结束后的空隙比较。缺失交通与步行距离明确标记无法评估。

## 轻协商执行闭环

```mermaid
flowchart TD
  Intent[选择需求与可选说明] --> Preview[createSuggestion 规则生成中立建议]
  Preview --> Draft[createDraft 保存原行程快照与 revision]
  Draft --> Diff[展示逐项 before / after]
  Diff --> Share{主动确认共享内容?}
  Share -- 否 --> Original[保留原计划]
  Share -- 是 --> Proposal[保存授权的提案与候选草稿]
  Proposal --> Confirm[切换模拟身份逐人确认]
  Confirm --> Guard{全部确认且草稿仍有效?}
  Guard -- 否 --> Block[拒绝应用 / 重新生成]
  Guard -- 是 --> Apply[applyDraft 写入当前旅行并递增 revision]
  Apply --> Check[重新检测时间冲突]
  Check --> Undo[保存前态 / 后态快照与撤销版本]
  Undo --> Restore{无后续编辑?}
  Restore -- 是 --> Recover[undoAdjustment 恢复原数组]
  Restore -- 否 --> Block
```

- “晚出发”：开始时间由用户输入，须晚于原计划首项；保留原时长，按 `max(原开始时间, 前项结束 + max(15, 已填交通分钟))` 安排后续活动，原先足够的空隙可吸收推迟，不必全部机械平移。
- “自由时间 / 减少景点”：选择首个未锁定的普通共同活动，改为自由活动，原地点与事项写入备注；不默默删除项目，不实现分支路线。
- “减少开销 / 其他目的地”：没有可靠价格和替代数据，只保留待协商提案，不生成虚假报价。
- 旧行程体检仍用 `optimizeSchedule()`，草稿改接同一确认和执行保护。已存在午餐时不重复插入，插入事项 ID 避免碰撞。

每份 draft 包含：`tripId / day / base / revision / items / changes / required / confirmations / confirmedContent / status`。确认需有效成员且去重；确认内容另存快照。应用时再校验当前原行程、版本、成员范围、内容一致性、活动格式、重复 ID、时间重叠与已填交通。应用后状态为 applied，再次调用拒绝。

撤销只保留最近一次调整：原数组、应用后快照、应用时版本与草稿 ID。手工编辑会清空旧撤销；服务层也会比较后态和版本，防止覆盖新修改。

## 隐私边界

输入原文仅存在 `NegotiationSheet` 的局部 ref。默认 `author=null`、`note=''`，规则根据用户选择的 intent 生成提案；补充说明不会被当成模型推理输入。仅当用户显式选择公开身份/说明，预览并点击分享后，授权内容进入 `state.proposals`。退出或切换身份清空未分享原文。本地存储可被设备持有者查看，不宣称真实匿名通信或服务端隔离。

## 费用与持久化

复用 `money.js`：严格金额字符串 → 整数分；每账单除以选定参与者人数，整除余数按顺序分配；付款额减应摊额形成净额。债权、债务按金额排序后贪心匹配，生成转账建议，不支付、不保证全局最少次数。编辑或删除账单触发 Vue computed 重新结算，测试验证总分守恒和转账后余额归零。

## Agent 术语

Trigger 对事件触发低风险检查，安静模式仅主动请求时运行。Context、Memory、Tools、Permission、MockProvider 为已有模块；新增规则执行集中在 Negotiation.js。不存在 LLM、RAG、向量库、多 Agent 辩论或 Personal Agent 连接。测试中的代码审查协作不属于产品功能。
