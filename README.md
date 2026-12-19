# WithUs 版本导航

- [v3.0 当前版本 · 旅行助手、行程与中文检索](v3.0/)
- [v2.0 历史版本](v2.0/)
- [v1.0 历史版本](v1.0/)

---

以下为根目录早期版本说明。

# WithUs · 第三阶段联网 MVP

当前已实现**本地真实 HTTP + SQLite 后端**与两个独立浏览器账号的数据协作。uniCloud 部署代码已提供，但尚未开通空间、绑定 AppID 或配置真实模型密钥；不是已上线的云端产品。

## 启动

需要 Node.js 24（服务端使用内置 SQLite），沿用已安装的前端依赖。

```sh
npm install
npm run bundle:server
npm run dev:api
# 另一个终端：
npm run dev:h5
```

当前预览 http://localhost:5174 ，API http://127.0.0.1:8787/api 。以终端实际端口为准，默认允许 5173–5175 的本机跨域。服务端仅监听本机，不是公网服务。SQLite 保存于 `server/data/withus.sqlite`，不要提交数据库或备份到公开仓库。

点击顶部「联网协作」，分别在两个浏览器/独立隐私窗口注册账号（密码至少10位），A创建空白旅行，B粘贴邀请码加入。页面编辑先成为待提交修改，点击「确认提交修改」写入服务器；其他客户端点击「刷新旅行」。冲突时保留当前修改并拒绝覆盖，用户确认后才能丢弃并刷新。会话令牌只存在内存；整页刷新需重新登录并查询旅行，已提交数据仍在数据库中。

「返回本地演示」保留答辩用原有数据；联网身份不能模拟切换。在线设置/偏好仅属当前浏览器临时设置，不伪称团队同步。

## 本轮交付

- 注册/登录/退出、随机邀请码、旅行创建与加入、服务器成员归属校验。
- 收藏/点赞、行程、账单、任务和本人状态共享；整数分结算与原有规则算法保持不变。
- 旅行版本CAS、服务端字段白名单；禁止伪造成员、他人点赞、任务归属及草稿确认。
- 私密原文独立存储并仅作者可查询；主动授权发布中立匿名提案。
- 待确认草稿、真实成员逐一确认、服务端应用和撤销；模型不能代替成员授权。
- 单次服务端模型适配器、上下文/输出/频次/时限限制、规则回退。**没有自主工具调用**；真实模型连通性待配置密钥验证。执行草稿来自现有规则引擎，模型只提供文字分析。
- 保持四个导航及现有视觉；联网入口使用弹层。未开发BYOK、OpenClaw、聊天、支付或地图。

## 文档与验证

- [本轮验证记录](docs/verification.md)
- [数据库及 uniCloud/微信部署步骤](docs/network-deployment.md)
- [服务端接口](server/README.md)
- [模型安全配置](docs/model-setup.md)
- 测试：`npm test`、`npm run test:e2e`（先启动 H5 和 API）。构建：`npm run build:h5`、`npm run build:mp-weixin`。
- 源码快照：`backups/stable-before-network-20261205.zip`。原目录无Git仓库，因此没有伪造提交或分支记录。

---

以下为前两阶段历史说明，联网能力以本节和最新验证记录为准。

# WithUs · 同行，不必同频。

面向多人旅行的轻量化智能协同系统。第二阶段在原 uni-app + Vue 3 项目上增量开发，使用 JavaScript Composition API、本地存储和确定性规则，不使用真实大模型或后端。

## 运行

已安装依赖。Node.js 20.19+，本机验证 Node.js 24。

```sh
npm install
npm run dev:h5
npm test
npm run test:e2e
npm run build:h5
npm run build:mp-weixin
```

当前预览：[http://127.0.0.1:5174/](http://127.0.0.1:5174/)。默认启动端口 5173；占用时顺延，以终端输出为准。Playwright 默认访问 5174，可通过 `WITHUS_TEST_URL` 环境变量指定。首次运行浏览器测试需 `npx playwright install chromium`。

```powershell
$env:WITHUS_TEST_URL='http://127.0.0.1:5173'
npm run test:e2e
```

## 第二阶段交付

- 四个页面保持“旅行 / 行程 / 账本 / 我们”。删除装饰英文、编号、坐标、重复宣传语；缩小封面，正文增大，设置收进次级弹层。
- 旅行空间支持查看详情、创建、进入、切换；新旅行为空行程，日期支持 1–14 天，沿用四位模拟成员。首页显示当前旅行状态和下一项尚未开始的安排。
- 现有收藏、点赞、行程增删改、冲突检测、体检、账单增删改、分类、整数分分摊与贪心结算保留。
- 明确切换模拟身份；点赞、付款人默认值、任务认领、完成/恢复待办、个人状态与方案确认使用当前身份。
- 轻协商：选择需求 → 可选补充说明 → 查看中立建议与逐项差异 → 明确分享 → 各模拟成员确认 → 再校验并应用 → 撤销。
- 可执行规则：推迟出发（保留时长，按已填交通和最小间隔调整后续活动）；把一个普通共同活动改为自由选择（不删除地点，原安排保留在备注）。
- 开销建议与其他目的地仅生成待商量文字，不编造报价、不自动替换已安排项目。保留原计划始终可选。
- 私密原文默认只在弹层内存，不保存。只有主动开启“公开补充说明”并确认分享，才保存对应文字；身份默认匿名。小团体可能推测身份，本地数据不构成后端隐私隔离。
- 每份草稿保存原行程快照、修订号、确认范围与内容快照。未全部确认、存在冲突、交通不足、草稿过期或内容变化时拒绝应用；重复确认不累加，重复应用拒绝。后续编辑不会被撤销覆盖。
- 默认泉州两日游，四名模拟大学生，预算 2,400 元。第二天 07:00 出发，上午紧凑；时间、费用和景点均为演示数据，未验证真实旅游可行性。

## 数据与旧版兼容

新存储键为 `withus.workspace.v2`。首次升级会读取旧键 `withus.demo.v1`，把原伦敦数据保留为单独旅行，并新增泉州演示；不删除旧键。已存在的新版本数据优先使用。

“设置 → 重置演示数据”只恢复泉州演示并进入该空间，保留其他新建旅行和迁移的伦敦旅行。每个旅行独立保存行程、账本、收藏、任务、提案、设置与撤销记录；刷新恢复当前旅行和模拟身份。

## 实际代码结构

```text
src/pages/index/index.vue       四项导航、当前旅行、身份入口
src/views/                     复用原四页面
src/components/ModalSheet.vue   共享弹层
src/components/TripSpaces.vue   创建/切换旅行
src/components/MemberPicker.vue 模拟身份切换
src/components/NegotiationSheet.vue 建议、差异、确认、执行
src/data/demo.js                原伦敦示例，保留旧测试
src/data/trips.js               泉州数据、日期校验、空间迁移
src/services/storage.js        reactive 工作区 + 当前旅行 state 兼容接口
src/utils/schedule.js           原时间检测和体检优化
src/utils/money.js              原整数分分摊及贪心结算，未改算法
src/agent/Negotiation.js        新增轻协商规则与受保护状态变更
src/agent/                     保留 Context/Memory/Tools/Trigger/Permission/MockProvider
src/styles/global.css          设计源文件
src/styles/h5.css              自动生成，勿单独编辑
scripts/generate-h5-styles.mjs  H5 自定义标签样式适配
```

不引入新业务依赖。页面仍通过原 `state.field` 访问当前旅行，避免重写账本及所有表单；新增工作区只负责选中哪个旅行。没有大规模架构重构。

## 文档与截图

- [答辩演示手册](docs/demo-guide.md)：三人分工、逐步点击、讲解要点、常见问答。
- [实际架构与流程](docs/architecture.md)：代码对应关系和 Mermaid 流程图。
- [功能清单与取舍](docs/delivery-report.md)：完成/模拟/未实现、主要修改文件、限制。
- [第二阶段验证记录](docs/verification-phase2.md)：测试与构建证据、移动端验证范围。
- 最新截图在 `screenshots/phase2/`；根 screenshots 中保留第一阶段截图供对比。

## HBuilderX 与微信小程序

1. 用 HBuilderX 导入本项目根目录（CLI 项目，含 package.json 与 src），执行 `npm install`。
2. H5 使用 `npm run dev:h5`，或支持 CLI 项目的 HBuilderX“运行到浏览器”。
3. 将自己的小程序 AppID 填入 `src/manifest.json` 的 `mp-weixin.appid`。
4. 执行 `npm run build:mp-weixin`，用微信开发者工具导入 `dist/build/mp-weixin`。也可配置 HBuilderX 微信开发者工具路径后运行到模拟器。
5. 已进行小程序编译检查，未进行微信开发者工具、真实软键盘或真机验收。SVG data URI 图标如被目标基础库限制，可转为本地 PNG。安全区采用 env(safe-area-inset-*)；短视口弹层由浏览器测试验证。

## 明确边界

规则驱动 Agent 原型，不是 LLM 推理。成员确认、身份、协作和匿名分享都在单台设备模拟。没有真实登录、支付、地图、预订、云数据库、跨设备同步、心理分析、满意度评分、复杂投票或分支行程。

旧版公共模型/BYOK 选择界面移到设置中保留，未新增任何真实接入能力，不读取或保存 API Key；旧 backend.js 接口仍明确抛出未实现错误。用户偏好只按授权本地保存，不用于推荐评分。

结算用整数分，余分按参与者顺序分配；转账用贪心匹配，不保证全局最少次数。行程规则只核验时间与已填写交通，不推测步行距离和景点开放信息。

上游依赖存在 npm 安全公告，保留根目录 `audit-production.json` 作为第一阶段审计记录，未将其描述为第二阶段新审计。正式公网部署前需统一升级 DCloud/Vite/Vue 并回归验证。

## 产品灵感与素材

《花儿与少年》启发事务协作：行程冲突、费用分歧、任务分工。《后会友期》提供多视角叙事、需求表达受阻和误解累积方面的沟通启发，不将其定义为旅行综艺。它们是设计灵感，不是已完成用户调研的证据。产品不提供关系修复或心理咨询。

保留第一阶段 Unsplash 摄影作为本地氛围素材。泉州封面不声称为当地实拍；地点、价格和开放时间未做现实核验。照片来源 ID：1513635269975-59663e0ac1ad（伦敦）、1564399579883-451a5d44ec08（博物馆）、1555396273-367ea4eb4db5（餐饮）、1519331379826-f10be5486c6f（公园）、1577083552431-6e5fd01aa342（艺术），均以 photo- 为前缀。运行不依赖外网图片服务。

最新视觉更新（2026-12-05）：纯色封面、参考图字体与留白、账本分类筛选及日期分组，见 [视觉更新说明](docs/visual-refresh.md)。最新截图位于 `screenshots/visual-refresh/`。
`n视觉比例专项（2026-12-05）：参见 [尺寸对照与验收说明](docs/visual-proportions.md)，修改前后截图保存在 `screenshots/proportion-pass/`。

Variant正式设计稿还原（2026-12-06）：[测量、截图对照及差异说明](docs/variant-ui-verification.md)。并排/叠加图位于 `screenshots/variant/`；统一设计变量位于 `src/styles/variant.css`。本轮未修改后端与业务算法。
