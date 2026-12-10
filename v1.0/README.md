# WithUs V1.0 · 正式旅行协作

WithUs 是一个面向小团体的旅行协作产品：一起收藏、一起排行程、一起记账、一起商量。V1.0 已从固定示例 Demo 改造为可以从空白旅行开始使用的正式产品，同时保留双人示例体验。

四个页面保持原有 Variant 视觉：**旅行 / 行程 / 账本 / 我们**。

## 三种使用方式

| 方式 | 入口 | 数据位置 | 身份 |
| --- | --- | --- | --- |
| 正式联网协作 | 首次进入输入昵称，创建旅行或用邀请码加入 | 服务端 SQLite（或 uniCloud） | 每台设备一个临时身份 + 邀请码 |
| 本机使用 | 首次进入填写昵称，选择「进入本机模式」 | 当前设备 | 本机资料 + 本机旅伴记录 |
| 双人示例 | 首次进入「先看看双人示例旅行」 | 当前设备，与真实旅行隔离 | 仅用于体验，不冒充真实账号 |

正式联网模式不要求邮箱、密码或注册登录；进入时只需昵称，之后通过邀请码加入旅行。每台设备有独立临时身份，成员之间不能代替对方改昵称、状态或任务。本机模式中的旅伴会明确标注为「本机成员」，不是真实联网账号。

## 快速开始

需要 Node.js 24（服务端使用内置 SQLite）。

```sh
npm install
npm run bundle:server
npm run dev:api
# 另一个终端
npm run dev:h5
```

- H5 默认地址：<http://localhost:5174/>（端口占用时以终端输出为准）。
- API：<http://127.0.0.1:8787/api>，数据保存在 `server/data/withus.sqlite`。
- 服务端默认只监听本机，不是公网服务。不要提交数据库文件。

### 两台设备体验

1. 浏览器 A 输入昵称和目的地，创建旅行。
2. 在「旅游管理」中复制邀请码。
3. 用独立浏览器/隐私窗口输入昵称 B，粘贴邀请码加入。
4. 双方编辑后会自动保存；另一端约 5 秒内自动更新，也可以手动点「刷新旅行」。
5. 需要两人确认的行程调整，由每位成员在自己的设备上确认后才可应用。

### 手机 / iPad / 电脑同一 Wi-Fi 使用

```sh
npm run dev:lan
```

终端会输出本机和局域网地址。其他设备连接同一 Wi-Fi 后，用 `http://<电脑局域网IP>:5174/` 打开，服务地址保持 `/api`。该方式只适用于可信局域网；跨网络/公网需要 HTTPS 部署，见 [部署说明](docs/network-deployment.md)。

也可以直接打开「先看看双人示例旅行」，一键体验完整数据；示例可以随时重置或退出，不会覆盖真实旅行。

## V1.0 功能

- **个人资料**：进入时设置昵称、随时修改昵称、选择头像、退出当前临时身份、刷新恢复会话。昵称更新会同步到所有共同旅行，历史账单和债务关系不变。
- **旅游管理**：一个入口集中展示当前旅行信息、成员、同步状态、邀请码、切换/创建旅行、编辑、结束/重开和删除；只需输入目的地即可创建空白旅行。删除与结束都有确认和服务端权限校验。旅行页使用纯色封面，暂不支持自定义背景图。
- **成员管理**：动态 1–20 人，验证了 1–8 人场景；邀请码加入、主动退出、创建者移除成员、创建者退出时转交身份。历史账单、债务和已退出成员记录保留；新成员不会自动承担加入前的消费。
- **共同收藏**：新增、编辑、删除、查看攻略链接、点赞/取消点赞、加入行程。
- **旅行行程**：按旅行日期逐日安排，新增、编辑、删除，修改起止时间、地点、交通时间、参与成员，区分共同活动、可选活动、自由活动。
- **共同账本**：新增、编辑、删除账单，修改付款人、金额、分类；账单自动按当前全部同行成员平均分摊，整数分结算自动重算。
- **旅行任务**：新增、编辑、删除、认领、取消认领、标记完成。
- **同行状态**：每位成员设置自己的状态，「大家的状态」会向所有当前成员展示；服务端只允许本人修改自己的状态。
- **旅行建议**：输入建议并确认后直接发布到共同建议列表；不再生成/保存草稿，所有同行成员可查看。
- **行程体检**：基于当前旅行的任意目的地、日期、成员、活动、交通时间和预算运行规则分析；生成候选调整后可查看、分享、逐人确认、应用和撤销。未配置真实模型时明确标注「规则分析（未使用模型）」，不编造依据。
- **示例隔离**：示例数据单独保存，载入/重置/退出不会覆盖用户真实旅行，也不在每张卡片上重复「演示」标签。

## 测试与构建

```sh
npm test                     # Node 单元/后端测试
npm run test:e2e             # Playwright（需先启动 H5 和 API）
npm run build:h5
npm run build:mp-weixin
```

最近一次验证（2026-12-09，macOS，Node.js 24.18.1）：

- `npm test`：60 项通过。
- `npx playwright test`：12 项通过，覆盖本机完整 CRUD、本机旅行建议、在线/本机旅行生命周期、示例隔离、两个独立临时身份课堂闭环、第三位成员加入/退出、多设备自动同步、远程删除冲突保护、会话恢复、退出与多宽度响应式布局。
- `npm run build:h5`：通过。
- `npm run build:mp-weixin`：通过，产物在 `dist/build/mp-weixin`。

详细证据见 [V1.0 验证报告](docs/verification.md) 和 [产品化交付说明](docs/v1-productization-report.md)。

## 四个页面截图

- [旅行](screenshots/product/final-01-journey.png)
- [行程](screenshots/product/final-02-itinerary.png)
- [账本](screenshots/product/final-03-wallet.png)
- [我们](screenshots/product/final-04-together.png)

更多关键页面：

- [首次进入](screenshots/product/final-00-onboarding.png)
- [旅游管理](screenshots/product/final-06-trip-spaces.png)（邀请码已遮挡）
- [个人资料](screenshots/product/final-08-profile.png)
- [成员管理](screenshots/product/final-09-members.png)（邀请码已遮挡）
- [编辑旅行](screenshots/product/final-10-trip-editor.png)
- [记一笔：按全部成员自动分摊](screenshots/product/final-03b-bill-form.png)
- [规则体检](screenshots/product/final-11b-agent-actions.png)
- [发布旅行建议](screenshots/product/final-12b-feedback-actions.png)
- [双人示例](screenshots/product/final-13-sample.png)
- [空白旅行](screenshots/product/final-14-empty.png)

截图来自正式联网模式下的两台设备临时身份与自建苏州旅行，不包含固定演示姓名或预置账单；邀请码为截图隐私做了遮挡。

## 文档

- [课堂展示脚本](docs/demo-script.md)
- [用户使用指南](docs/user-guide.md)
- [V1.0 产品化交付说明](docs/v1-productization-report.md)
- [验证报告](docs/verification.md)
- [硬编码内容审查](docs/hardcoded-audit.md)
- [需求验收对照表](docs/acceptance-checklist.md)
- [架构说明](docs/architecture.md)
- [服务端接口](server/README.md)
- [部署说明](docs/network-deployment.md)
- [模型配置（可选）](docs/model-setup.md)

## HBuilderX 与微信小程序

1. 用 HBuilderX 导入项目根目录（CLI 项目，含 `package.json` 和 `src`），执行 `npm install`。
2. H5 可运行 `npm run dev:h5`，或在 HBuilderX 选择「运行到浏览器」。
3. 如需真机/正式发布，在 `src/manifest.json` 填写自己的微信小程序 AppID。
4. 执行 `npm run build:mp-weixin`，用微信开发者工具导入 `dist/build/mp-weixin`。
5. 当前构建产物使用 `touristappid` 作为测试 AppID；正式发布前必须替换，并配置 HTTPS API 域名、合法请求域名与隐私协议。

## 边界与已知限制

- 本仓库验证的是本机 H5 + 本地 HTTP/SQLite；uniCloud 代码保留但未开通、未部署、未验证真实云数据库。
- 微信小程序已完成编译；微信开发者工具导入和真机预览需要在配置 AppID/域名后按部署文档执行，不能把编译通过描述为真机验收。
- 未接入真实模型时，行程体检使用确定性规则。真实模型是可选能力，不配置也完整可用；模型只提供文字建议，不能代替成员确认。
- 已退出成员的历史账单和债务保留，但成员无法继续编辑该旅行；任务在成员退出后会转为待认领。
- 未开发：支付、实时聊天、地图/预订、多智能体、OpenClaw、BYOK、社交社区、新一级页面。
- 本地 SQLite 适合课堂和单机演示；公网生产需要 HTTPS、反向代理、备份、监控、临时身份恢复和更完整的反滥用能力。

## 历史版本

第一、二、三阶段的说明、截图与验证记录保留在 `docs/` 和 `screenshots/` 中，作为演进证据。当前 README、用户指南和 V1.0 验证报告以正式产品行为为准。
