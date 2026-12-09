# WithUs 真实多人协作能力审计

审计日期：2026-12-06（Asia/Shanghai）。项目：`E:/myfirsthtml/学科实践`。

## 1. 结论与适用范围

**当前代码支持四个独立账号使用同一个后端协作；本轮已在同一台电脑上的四个独立 Chromium 进程中实际验证。它不是仅靠 Demo 身份切换的假协作。**

**当前部署尚不能直接交给四位用户在各自手机或电脑上访问。** 后端只监听 `127.0.0.1:8787`，前端默认连接同一回环地址，未部署公共 HTTPS 服务或 uniCloud。四台设备上的 `127.0.0.1` 各自指向自己，不会指向这台开发电脑。本轮没有四台物理设备测试，不将四浏览器验证称为四设备验证。

使用现有真实协作的必要条件：

1. 每人注册/登录自己的账号，从顶部「联网协作」进入服务器旅行。
2. A 创建**联网旅行**，B/C/D 使用服务器返回的邀请码加入。首页的本地旅行创建和「模拟身份」不属于这条链路。
3. 收藏、点赞、行程、账单和任务先修改当前页面内存；必须进入联网面板点击「确认提交修改」并确认，才写入服务器。
4. 其他成员主动点击「刷新旅行」获取更新。切换底部页面不等于刷新服务器。
5. 浏览器刷新/关闭后需要重新登录，再从「我的旅行」进入；已提交内容仍在。未提交编辑刷新后丢失。

本轮未修改 `src`、`server` 或云函数业务实现；新增审计脚本、报告及测试证据。构建重生成原有 H5 样式与 dist 产物。现有目录不是 Git 仓库，无法提供 Git diff 证明；本轮所有源代码写入仅针对审计脚本与报告。原有用户旅行未被测试编辑；审计创建了专用测试账号、旅行及失败尝试的数据。

状态约定：**已实现且测试通过 / 已实现但未经验证 / 仅本地模拟 / 尚未实现**。状态只覆盖注明的测试范围，不代表已通过生产安全审计或公网验收。

## 2. 用户认证

| 项目 | 状态 | 实现与证据 |
|---|---|---|
| 真正注册与登录 | 已实现且测试通过 | `core.cjs` 的 `createCore()` 中 `register/login` 分支；四账号通过 UI 注册，A/B 通过 UI 重新登录。按钮名虽为「注册测试账号」，实际调用后端并入库 |
| 独立用户 ID | 已实现且测试通过 | `id()` 使用 `crypto.randomBytes(18)`，生成 36 位十六进制 ID；四个不同 ID，详见结果 JSON |
| 服务端密码校验 | 已实现且测试通过 | 注册保存独立随机盐与 `scryptSync(...,64)` 摘要；登录用 `timingSafeEqual`；错误密码返回 `AUTH` |
| 独立身份凭证 | 已实现且测试通过 | 每次认证生成 288 位随机 token；服务器以 SHA-256(token) 为 sessions 键，关联 userId/userKey，7 天过期。四凭证互不相同，不写入报告 |
| 服务端身份确定 | 已实现且测试通过 | 每次请求查 sessions，再查 users；成员校验使用服务端解析出的 `u.id`，不信任客户端传入的成员身份 |
| 退出及重新登录 | 已实现且测试通过 | `logout` 删除当前会话；旧 token 再访问返回 `AUTH`。重新登录返回同一用户 ID、新 token，恢复旅行 |
| 自动恢复登录 | 尚未实现 | `connection.token/user/trip` 仅为 Vue 内存状态，刷新后为空；不是账号或数据库丢失 |
| Demo 身份切换 | 仅本地模拟 | `MemberPicker.vue` 修改 `workspace.memberId`；联网状态下按钮 disabled。顶部入口也区分「模拟身份/已登录」 |
| 微信身份、邮箱验证、找回密码 | 尚未实现 | 当前为自建测试账号体系；邮箱字段未进行邮箱格式或所有权验证 |

关键代码：

- [服务端认证、邀请码与权限](../uniCloud-aliyun/cloudfunctions/withus/core.cjs)：`id/hash`、`createCore`、`validatePatch`；认证约第 189 行，session 校验第 239 行。
- [联网面板](../src/components/CloudPanel.vue)：`authenticate`、`logout`、`openTrip`；注册、登录、退出均接入实际 API。
- [连接状态及传输](../src/services/connection.js)：`api`、`installTrip`；请求携带 token，响应返回前检查会话是否切换。
- [存储适配](../src/services/storage.js)：`enterOnline/leaveOnline`，进入联网时将当前成员设为认证用户 ID。
- [Demo 身份组件](../src/components/MemberPicker.vue)与[页面入口](../src/pages/index/index.vue)。

退出只撤销当前 token，不是所有设备会话；关闭浏览器也不会调用服务端注销，原会话到期前仍有效。令牌不保存在 localStorage，避免将浏览器模拟成员当作认证依据。

## 3. 邀请码和成员关系

**已实现且测试通过**：A UI 创建空白旅行，服务端生成邀请码；B、C、D 各自在自己的浏览器输入邀请码加入；四人都可读取同一旅行；重复加入不新增成员、不改变 version；无效码返回 `NOT_FOUND`，未入团 B 读写旅行返回 `FORBIDDEN`。

`core.cjs`：

- `createTrip`（约第 259 行）：创建旅行、初始成员、空共享列表、每日日程空数组。
- `inviteCode: id().toUpperCase()`：18 字节随机数，即 144 位随机性，36 位十六进制字符串。没有邀请码到期/撤销/轮换，也没有随机碰撞后的显式重试；不将随机生成宣称为数学上绝不重复。
- `invites[code] -> tripId` 保存邀请映射；`joinTrip` 不区分输入大小写，最多 20 人，四人不受容量限制。
- `trips.members` 保存成员资料，`user_trips[userId].ids` 保存用户旅行索引；没有单独的 trip_members 表。
- `getTrip/saveTrip` 等操作统一复核 `t.members.some(m => m.id === u.id)`。`listTrips` 也再次校验成员关系。
- 任意已认证用户都可调用创建旅行分支；本轮界面实测创建者为 A，不声称逐一测试过 B/C/D 创建自己的另一个旅行。

邀请码是一种持有码加入机制：知道有效邀请码的登录用户可以加入，不需要创建者再次审批。当前全体成员可看到邀请码；没有成员踢出/退出、管理员角色或只读成员角色。

## 4. 数据到底存在哪里

| 数据 | 实际存储 | 状态 |
|---|---|---|
| 真实账号、会话、旅行、成员、共享数据 | `server/data/withus.sqlite`，Node 24 内置 SQLite | 已实现且测试通过 |
| Demo 旅行及模拟成员 | `uni.setStorageSync('withus.workspace.v2', ...)`，H5 对应浏览器 localStorage；旧键 `withus.demo.v1` 可迁移 | 仅本地模拟 |
| 联网页面尚未提交的编辑 | `connection.trip` 内存快照 | 已实现且测试通过（刷新会丢失） |
| 当前登录 token、当前旅行选择 | Vue 响应式内存 | 已实现且测试通过（不自动恢复） |
| uniCloud 云端数据 | schema、云函数和适配代码存在，但没有服务空间部署 | 已实现但未经验证（指代码）；实际云部署尚未实现 |

[server/repository.cjs](../server/repository.cjs) 的 `Repository` 创建 `records(bucket TEXT, id TEXT, data TEXT, PRIMARY KEY(bucket,id))`，JSON 数据存于 data 列；使用 WAL、参数化 SQL、串行事务队列与 `BEGIN IMMEDIATE/COMMIT/ROLLBACK`。这是真实的**本机服务端数据库**，不是云数据库，也不是浏览器缓存。WAL 模式下新数据还可能位于 `withus.sqlite-wal`，不能只根据主文件大小判断数据量或直接复制主文件充当完整备份。

主要 bucket：

- `users`：账号、盐、密码摘要。
- `sessions`：token 摘要键、用户关联和过期时间。
- `trips`：members、favorites、itinerary、bills、tasks、statuses、公开 proposals、version/revision/undo。
- `user_trips`、`invites`：用户旅行关系和邀请映射。
- `private_feedback`：作者、原文、中立预览、来源和旅行 ID，独立存储。
- `private_proposals`：尚未分享的行程建议。
- `agent_logs`、`attempts`、`usage`：分析元数据、登录失败计数、调用限额。

物理数据库只读核验已确认四个用户索引、四成员旅行、88.01 元账单、任务和私密反馈记录。口令摘要与明文不同，session 使用 token 哈希键。数据库中的私密原文为明文，隔离是应用服务端权限隔离，不是数据库管理员无法读取的加密保证。

## 5. 各业务功能真实实现程度

分类：A = 写入服务端数据库；B = 浏览器本地存储；C = 前端模拟/内存；D = 后端有接口但缺少对应前端使用流程。同一个功能可能有独立的 Demo 与联网路径。

| 功能 | 联网路径与状态 | 分类及限制 |
|---|---|---|
| 收藏景点 | 已实现且测试通过：A UI 新增、确认提交，B 刷新可见 | A；未提交时仅内存。`Journey.save` → state Proxy → `syncChanges/saveTrip` |
| 景点点赞 | 已实现且测试通过：A/B/C/D 分别点赞，数据库存四个 ID；冒改他人点赞被拒绝 | A；服务端 `validatePatch` 比较其他成员 likes；不是单一共享计数 |
| 行程新增/修改/删除 | 已实现且测试通过：B 三种操作，A 分别刷新核对 | A；`Itinerary.save/remove` → `saveTrip`，服务端校验数据格式及 version |
| 费用记录 | 已实现且测试通过：B 记账 8801 分，A 读取同一账单 | A；费用编辑/删除有前后端实现，但本次新增四账号脚本未逐项执行联网编辑/删除，属于已实现但未经验证的子场景 |
| 费用结算 | 已实现且测试通过：四人分摊，A→B 22.01 元、C→B 22.00 元、D→B 22.00 元 | 基于 A 类账单在前端执行确定性算法；不是假数据。没有服务端独立结算结果表，也没有支付/到账确认 |
| 任务创建/认领/完成 | 已实现且测试通过：A 创建，B 认领并完成，A 刷新可见；A 抢改 B 任务被拒绝 | A；`CloudPanel.addTask`、`Together.claim/complete` → `saveTrip` |
| 私密反馈提交 | 已实现且测试通过：A 提交；A 可读原文；B/C/D 原文请求被拒绝 | A；`submitFeedback/getFeedback` 按 owner 校验；普通 `getTrip/listTrips` 不返回原文 |
| 私密历史恢复入口 | 尚未实现 | D（部分）：`getFeedback(id)` 后端存在，但 CloudPanel 没有恢复历史私密反馈的列表/按钮；前端预览关闭或刷新后消失，不能据此说数据库已删除 |
| 匿名提案发布/查看 | 已实现且测试通过：授权前无公共提案，A 确认后 B UI 可见；公共数据无原文及 author/owner 字段 | A；`publishFeedback` 服务端检查 owner 和 confirmed。小团体仍可推测身份 |
| 行程建议确认/应用/撤销 | 已实现且测试通过（现有双账号测试与核心测试） | A；服务端按真实成员确认、校验草稿及版本；本次四账号补测未执行四人一致确认流程 |
| 自愿状态 | 已实现但未经验证（本轮四人正常写入流程） | A 路径存在；冒改他人状态的拒绝已通过本轮测试 |
| 设置/偏好/旧版模型选项 | 仅本地模拟 | Demo 为 B/C；联网 `settings/preferences/events` 不在 editableTrip 白名单，刷新会重建，不跨人同步 |
| 真实模型 API | 已实现但未经验证 | 接入代码存在；本轮实际 source=rules，使用固定通用回退文字，不声称反馈已由真实模型理解或生成 |
| 本地四人演示 | 仅本地模拟 | B/C；与真实账号、数据库完全不同 |

费用核心位于 [src/utils/money.js](../src/utils/money.js) 的 `calculateSettlement()`，整数分平均分摊、余分按参与者顺序分配，再贪心匹配净债权债务。UI 在 [Wallet.vue](../src/views/Wallet.vue) 的 computed 中调用，不保证全局最少转账次数。

共享写入采用整个旅行可编辑字段的 version 比较，不是逐行实时合并。旧版本返回 `CONFLICT`，不会静默覆盖，但用户需要刷新并重做冲突修改。普通成员允许共同修改账单和行程，不是“只有创建者可编辑”；任务、点赞、状态有更严格的本人权限。

## 6. 实际双账号及四账号测试记录

所有成功结论来自本轮运行，不沿用历史宣称。H5 和 API 在审计开始时已运行，分别检查监听端口后复用；中途实际重启了 API。等价启动方式：

```powershell
npm run dev:api
npm run dev:h5 -- --port 5174 --strictPort
```

现有回归：`npm run test:e2e`，**7 组通过**，其中 `network-collaboration.spec.js` 使用两个独立 BrowserContext，执行用户要求的注册、创建、加入、收藏、行程、账单、反馈权限、公开提案，以及建议确认/应用、版本冲突、网络失败回退。

补充审计：[scripts/multi-user-audit.cjs](../scripts/multi-user-audit.cjs)，**21 个检查步骤通过**，使用 **4 个独立 Chromium 进程，每个独立 context**。无 storageState 复制，不注入前端身份，不通过 Demo 切换按钮操作。所有主要业务成功写入均从 UI 发起；越权请求、SQLite 核验和持久化比对另走明确的直接请求/只读检查。

成功运行时间：2026-12-06 18:54:54–18:55:12（北京时间）。

| 用户 | 独立服务端用户 ID |
|---|---|
| A | `57999ecc71c8378a0613ac3dfdcf7289daf4` |
| B | `d6f42a64533b7bb6656018ef1f399f19d2f3` |
| C | `e9bf2d99305b1c7d47684e8ccb981720427f` |
| D | `ab35ec69e1463657cc67cb37719c80b8e893` |

旅行 ID：`19e507f9f547673235738953b8b93b3f350f`。测试密码随机生成，仅存脚本进程内存；未写入报告。测试账号不作为交付登录账号。

| 实际检查 | 状态/结果 |
|---|---|
| A、B 独立注册；C、D 也注册 | 已实现且测试通过，4 个不同 ID 和 token |
| A 创建空白旅行、得到邀请码 | 已实现且测试通过，空数组与初始成员经响应核对 |
| B、C、D 输入邀请码加入 | 已实现且测试通过，4 成员；重复加入仍为 4 |
| A 添加景点，B 刷新 | 已实现且测试通过；提交前服务端仍为 0，提交后为 1 |
| 四账号分别点赞 | 已实现且测试通过，服务端 likes 含 4 个不同 ID |
| B 新增、修改、删除行程，A 刷新 | 已实现且测试通过，名称/10:00 开始时间/删除均核对 |
| B 新增 88.01 元账单，A 看结算 | 已实现且测试通过，A/C/D 分别向 B 转 22.01/22.00/22.00 元 |
| A 创建任务、B 认领并完成 | 已实现且测试通过，A UI 和数据库均看到 B/已完成 |
| A 提交私密反馈、B 尝试读取 | 已实现且测试通过，B/C/D 都返回 FORBIDDEN |
| A 确认发布、B 查看 | 已实现且测试通过，B 只收到公开提案 |

原始机器证据：[results.json](../screenshots/multi-user-audit/results.json)。截图：[共享行程](../screenshots/multi-user-audit/a-shared-itinerary.png)、[四人账本结算](../screenshots/multi-user-audit/a-shared-wallet.png)、[四成员及任务](../screenshots/multi-user-audit/a-four-members-task.png)、[B 获授权提案](../screenshots/multi-user-audit/b-authorized-proposal.png)。

### 测试期间真实失败与修正范围

- 基础测试首次沙箱运行 37/38，通过 HTTP 的测试因 Windows `connect EACCES` 失败；允许本机网络访问后，**未改测试/业务代码**重跑 38/38 通过。
- 新增脚本第一次、第三次在“错误邀请码→立即替换为有效码”处失败；第三次采集到请求仍为 18 字符旧无效码，而非 36 字符新码。`uni-h5` 的 `useValueSync/triggerInputFn` 使用 100ms throttle；脚本随后在这一输入点等待 150ms，按正常操作节奏重测通过。**这是快速输入提交的边界，不声称已修复产品问题。** 建议后续保证提交读取最新输入值。失败证据：[attempt-1.json](../screenshots/multi-user-audit/attempt-1.json)、[attempt-3.json](../screenshots/multi-user-audit/attempt-3.json)。
- 第二次补测已经发布提案，但断言在底层“我们”页面和弹层同时匹配到相同文字，触发 Playwright strict mode。只将审计定位器限定到 `.sheet`，没有删断言或修改结果。记录：[attempt-2.json](../screenshots/multi-user-audit/attempt-2.json)。
- 本轮没有修改原有测试期望或业务实现以达成通过。

## 7. 权限与基本安全测试

下列项目均为**已实现且测试通过**，验证的是服务端结果，而非按钮是否隐藏：

| 请求 | 实际结果 |
|---|---|
| 未入团 B 读取/写入 A 的旅行 | `FORBIDDEN` |
| 无 token 读取旅行 | `AUTH` |
| 错误密码登录 | `AUTH` |
| B/C/D 读取 A 原始反馈 | `FORBIDDEN` |
| B 代 A 发布反馈，即使 confirmed=true | `FORBIDDEN` |
| A 发布反馈但 confirmed=false | 拒绝，公共提案仍为 0 |
| B 修改 A 点赞或状态 | `FORBIDDEN` |
| A 抢改 B 已认领任务 | `FORBIDDEN` |
| saveTrip 注入 private_feedback 或 proposals | 白名单拒绝 |
| 旧 version 提交修改 | `CONFLICT` |
| 已退出 token 再访问 | `AUTH` |
| getTrip/listTrips 泄露其他人反馈原文 | 本次请求结果均不含原文 |

确认字段是服务端 API 的授权参数，不是不可伪造的人类点击证明；拥有本人 token 的客户端可主动调用本人允许的动作。服务端承担身份、归属、版本和字段限制，前端负责展示具体变更和确认交互。

仍未达到开放生产服务的条件：邮箱验证、注册防滥用、账号恢复、邀请撤销/有效期、成员管理、可靠备份与运维尚未实现。数据库原文不加密；HTTP 明文仅适合当前回环开发环境。CORS 不是身份认证，不能用配置 CORS 代替 session/membership 校验。本轮是有限功能与权限审计，不是穷尽性渗透测试。

## 8. 持久化实测

| 场景 | 状态 | 观察 |
|---|---|---|
| A 浏览器刷新 | 已实现且测试通过 | 登录态清空；重新登录返回同一 ID，再进入旅行恢复已提交收藏/账单/任务/提案 |
| A 退出并重新登录 | 已实现且测试通过 | 旧 token 失效，新 token 恢复相同旅行 |
| 关闭 B 整个浏览器进程，再打开全新进程 | 已实现且测试通过 | 新 context 无前浏览器状态；输入账号密码后恢复旅行 |
| 实际重启后端进程 | 已实现且测试通过 | 核实监听 8787 的进程为 WithUs `node server/index.cjs` 后终止 PID 29164，启动 PID 44208；对同一 SQLite 的旅行快照逐字段比对相等，四会话仍有效，A 私密原文仍可读 |
| 未提交新增收藏后刷新 | 已实现且测试通过（验证丢失边界） | 未提交收藏消失；服务端已提交收藏保留 |
| 四浏览器 localStorage 检查 | 已实现且测试通过 | 不含当前联网旅行 ID、账号 token 或本次私密原文 |

这里“数据恢复”指已提交数据库内容恢复，不包含自动登录、未提交草稿恢复或私密历史 UI 恢复。

## 9. 构建与尚未验证的环境

### H5 构建

`npm run build:h5`：**已实现且测试通过**，本轮退出码 0，`DONE Build complete`。本机 H5 地址为 `http://localhost:5174/`。存在两个既有字体静态 URL 构建时留待运行时解析的提示，不是构建失败。

### 微信小程序构建

`npm run build:mp-weixin`：**已实现且测试通过**，本轮退出码 0，输出 `dist/build/mp-weixin`。**构建成功不等于微信登录、真机联网或四设备协作通过。**

### 云与设备

- uniCloud 仓库适配、云函数与 schema：**已实现但未经验证**，未部署真实空间；不能由 SQLite 测试推导云事务已验证。
- 微信真实 AppID、真机联网、四台物理设备验收：**尚未实现**相应配置/交付，本轮没有运行验证。`src/manifest.json` 的 mp-weixin.appid 为空。
- 真实模型服务调用：适配代码**已实现但未经验证**；当前实际请求走 `source=rules`，没有声称调用了付费模型。

## 10. 下一步优先级及需要修改的模块

1. **先让四台设备能访问同一后端。** 二选一：开通并部署现有 uniCloud；或部署 Node 24 服务并通过 HTTPS 反向代理提供 `/api`。配置前端 `VITE_WITHUS_API_URL`/登录面板服务地址、服务端 `WITHUS_ALLOWED_ORIGINS`。`server/index.cjs` 当前回环监听可保留给同机反向代理；直接内网暴露则需另行受控配置监听地址。只把前端链接换成开发机 IP 不够，`connection.js` 也仅允许非回环地址使用 HTTPS。已有操作说明见 [network-deployment.md](network-deployment.md)。
2. **部署后做四台独立设备验收。** 使用四个真实用户自己的账号，重跑本报告流程；微信需真实 AppID、合法网络域名或绑定 uniCloud。不能把本轮浏览器测试直接勾为真机通过。
3. **提高编辑可靠性。** `CloudPanel.vue` 提交前确保输入已同步，解决快速替换邀请码旧值问题；评估明确的未提交提醒、草稿恢复和冲突对比体验。当前全量 CAS 已避免静默覆盖，暂不需要重写核心算法。
4. **补齐登录与私密历史体验。** `connection.js/CloudPanel.vue` 设计安全会话恢复；服务端新增“本人历史”查询及前端恢复入口。不要以简单长期存 localStorage token 冒充完整会话方案。
5. **再补账号与运维边界。** 邀请撤销/过期、成员管理、注册保护、账号恢复、数据库备份、服务进程托管；开放公网前完成相应验证。

**最终判断：四个真实独立账号共同编辑同一旅行的核心能力已经存在，并经本机四独立浏览器实测通过；当前仍是本地联网 MVP，尚不是四个人拿各自设备即可直接使用的已部署产品。优先补部署与跨设备验收，无需为四人支持重做现有认证、邀请和结算算法。**
