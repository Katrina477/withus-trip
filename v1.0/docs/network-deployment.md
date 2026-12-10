# 联网后端、数据库与小程序部署

## 本地真实服务

`npm run dev:api` 使用 Node.js 24 自带 SQLite，无外部数据库依赖；`npm run dev:h5` 使用现有 uni-app。API监听127.0.0.1，默认8787。其他浏览器端口须通过服务端 `WITHUS_ALLOWED_ORIGINS` 列出准确Origin。前端 `VITE_WITHUS_API_URL` 仅可配置公开的服务地址，不得包含密钥；默认本机API，也可在联网登录面板填写。

普通成员可共同修改旅行活动和费用；只有当前账号可改变自己的点赞、状态和已认领任务。旅行快照按version进行原子比较写入。H5客户端在冲突时会尝试按 id 做一次三方合并，能合并的不同项不会要求重做；双方修改同一项时仍保留本地修改并提示刷新，不静默覆盖。没有 WebSocket；联网客户端每约 5 秒轮询一次最新 version，另一端通常会自动更新，也可手动刷新。H5登录态使用 HttpOnly + SameSite=Strict Cookie，不把令牌写入 localStorage；小程序等非 Cookie 环境使用内存令牌。

## 数据模型

为避免跨集合批量同步并保持旧页面适配，成员及共享列表合并进单个旅行文档。云数据库集合均以 `withus_` 为前缀，本地SQLite使用相同bucket语义。

| 集合 | 数据与访问 |
|---|---|
| users | 账号、显示名、scrypt盐和密码摘要；不公开查询 |
| sessions | 令牌SHA-256摘要、用户关联、7天到期时间 |
| trips | 旅行信息、members（trip_members）、favorites、itinerary（itineraries）、bills（expenses）、tasks、公开proposals、revision/version、受控undo |
| user_trips | 用户可访问旅行ID索引；服务端仍复核成员身份 |
| invites | 144位随机邀请码到旅行ID的映射 |
| private_feedback | 作者ID、旅行ID、原始内容和中立预览；仅本人可读 |
| private_proposals | 未公开的行程分析预览；仅本人能发布 |
| agent_logs | 用户/旅行ID、操作、来源、回退原因、时间；无私密原文或模型密钥 |
| attempts / usage | 登录失败限额、每账号每小时20次分析限额 |

`uniCloud-alipay/database/*.schema.json` 全部拒绝客户端直接读写；仅云函数以服务端权限访问。授权检查在 `core.cjs` 中，每次请求校验session、成员归属和具体操作。无需导入默认用户；启动时通过注册建立自己的测试账号。无硬编码账号或默认密码。初始化SQLite自动建表。

## uniCloud（尚未部署）

1. 自行注册/登录DCloud，开通 uniCloud 服务空间，选择支付宝云。用户已确认阿里云不可用，改用支付宝云；当前尚未开通。
2. 在HBuilderX打开现有项目，使用真实DCloud应用标识替换 `src/manifest.json` 中的演示 `__UNI__WITHUS`。关联项目根目录 `uniCloud-alipay` 与自己的服务空间。
3. 执行 `npm run bundle:server`，将现有规则算法生成云函数CommonJS副本，不修改原算法。
4. 在HBuilderX初始化/上传 `uniCloud-alipay/database` 中全部schema。检查集合客户端read/create/update/delete都为false。
5. 上传部署 `uniCloud-alipay/cloudfunctions/withus`（含generated、core、model、cloud-repository与package.json）。使用支持Node18及以上的运行环境。不要覆盖空间内无关同名函数。
6. 在联网登录面板将服务地址填为 `unicloud`，走 `uniCloud.callFunction({name:'withus',data:…})`；也可在前端构建环境设置 `VITE_WITHUS_API_URL=unicloud`。SDK需要正确绑定空间并重新运行。未绑定时会给出错误，不假装部署成功。
7. 部署后重新注册两账号并执行验收流程。当前本地SQLite数据不自动上传云端，两个环境独立。

云适配采用单文档事务读写；模型HTTP调用在事务外，保存结果前重新验证会话、成员和旅行版本。真实服务空间的事务行为和配额仍需上线前验证。默认建议callFunction，不需要开启云函数URL化；若改为HTTP公开入口，需额外配置HTTPS、域名和跨域策略。

官方参考：[云函数](https://doc.dcloud.net.cn/uniCloud/cf-functions.html)、[数据库事务](https://doc.dcloud.net.cn/uniCloud/cf-database?id=start-transaction)、[调用云函数](https://doc.dcloud.net.cn/uniCloud/cf-callfunction)。

## 模型

仅在后端进程环境或云函数环境配置 `WITHUS_MODEL_URL`、`WITHUS_MODEL_NAME`、`WITHUS_MODEL_KEY`，然后重启服务。详见 `model-setup.md`。不要把Key填入前端服务地址或VITE变量，不要发送到聊天中。

模型未配置时source=rules；配置后必须看到source=model并核对服务商调用记录才可认定真实连通。单次AI辅助分析，不实现Function Calling。执行草稿始终由规则算法生成并校验，文本建议不是执行指令。

## 微信小程序（编译通过，运行待配置）

1. 开通小程序并获取真实AppID，填写 `src/manifest.json` 的 `mp-weixin.appid`，不要使用虚构ID。
2. `npm run build:mp-weixin` 后，微信开发者工具导入 `dist/build/mp-weixin`；或在HBuilderX选择运行到微信开发者工具。
3. 绑定uniCloud后用 `unicloud` 服务地址；使用自己的HTTP后端时必须为HTTPS，并配置小程序request合法域名。真机的127.0.0.1指手机自身，不能访问本机回环服务。
4. 本机可装有微信开发者工具；工具路径以实际安装位置为准。本次在 macOS 上尝试 CLI 导入 `dist/build/mp-weixin`：IDE 服务能够启动，但 `touristappid` 被拒绝（「不存在此 AppID」）。在工具设置→安全设置中打开服务端口并登录后，仍需填写真实 AppID 才能完成导入/运行。
5. 当前manifest保留演示阶段 `urlCheck:false`，仅用于开发；正式发布应开启域名校验并完成合法域名配置。当前没有AppID，不具备真实微信身份/真机验证条件。

本地测试账号适用于课程与单机使用。成员退出、创建者移除成员、邀请码加入已实现；邀请码过期/撤销、邮箱验证、找回密码、注册防滥用、数据保留与清理、监控和运维策略仍未实现。本轮未宣称完成公网生产运营能力。
