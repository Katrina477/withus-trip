# 微信小程序与 uniCloud 部署步骤

当前状态：已填入微信 AppID `wxbce833d891728df3`；微信开发者工具已登录并成功编译预览。支付宝云服务空间 `withus`（`env-00jy773knjkn`）已绑定；10 个数据库 schema 与 `withus` 云函数已上传。HBuilderX 编译日志确认使用默认服务空间，微信开发者工具预览包约 1.7 MB，已生成预览二维码。

## 1. 准备

- 微信小程序 AppID（微信公众平台 → 开发管理 → 开发设置）。
- DCloud 账号，并在 HBuilderX 中登录。
- 一个 uniCloud 支付宝云服务空间（免费额度足够课堂测试）。
- 微信开发者工具已登录，且已打开服务端口（设置 → 安全设置）。

## 2. HBuilderX 关联 uniCloud

> 已完成：HBuilderX 已绑定 `withus`，以下命令/操作保留作为复现记录。

1. 用 HBuilderX 打开项目根目录。
2. 在 `uniCloud-alipay` 目录上右键，选择「关联云服务空间或项目」。
3. 新建或选择自己的支付宝云服务空间。
4. 在 `uniCloud-alipay/database` 上右键，上传全部 schema（已上传）：
   `withus_users`、`withus_sessions`、`withus_trips`、`withus_user_trips`、`withus_invites`、`withus_private_feedback`、`withus_private_proposals`、`withus_agent_logs`、`withus_attempts`、`withus_usage`。
5. 在 `cloudfunctions/withus` 上右键 → 上传部署（含 `generated`、`core.cjs`、`cloud-repository.cjs`、`model.cjs`、`index.js`、`package.json`）。已通过 CLI 上传成功。

> 如果云函数报模块缺失，先在本机执行 `npm run bundle:server`，确保 `generated/*.cjs` 是最新。支付宝云数据库适配器会优先使用 `db.runTransaction`，并回退到 `startTransaction`。

## 3. 配置环境变量（可选模型）

在 uniCloud 云函数配置中可设置：

- `WITHUS_MODEL_URL`
- `WITHUS_MODEL_NAME`
- `WITHUS_MODEL_KEY`

不配置时自动使用规则分析，不影响基础功能。不要把 Key 写入 `VITE_*`、前端源码或截图。

## 4. 构建小程序

在项目根目录：

```sh
npm run build:mp-weixin:cloud
```

该命令会以 `VITE_WITHUS_API_URL=unicloud` 构建，前端通过 `uniCloud.callFunction({ name: "withus" })` 调用云函数。

如果只在微信开发者工具中预览并使用本机后端，用普通构建：

```sh
npm run build:mp-weixin
```

此时小程序请求 `http://127.0.0.1:8787/api`，必须在开发者工具中勾选「不校验合法域名」，且只能在运行开发者工具的电脑上预览，手机预览不可用。

## 5. 微信 AppID 与导入（已完成预览）

1. `src/manifest.json` 已填入 AppID `wxbce833d891728df3`，并声明 `"vueVersion": "3"`。
2. HBuilderX 已用 `cli launch mp-weixin` 编译成功，产物在 `dist/dev/mp-weixin`，日志确认默认服务空间为 `env-00jy773knjkn`。
3. 微信开发者工具已导入 `dist/dev/mp-weixin` 并生成预览二维码（约 1.7 MB）。
4. 真机预览前确认微信账号有该 AppID 的开发权限；预览二维码会过期，需要重新生成。

正式发行还需要在 HBuilderX 的 `manifest.json` 基础配置中点击「重新获取」真实 DCloud AppID（当前仍是演示标识 `__UNI__WITHUS`），否则 `cli publish mp-weixin` 会报 appid 不存在。

## 6. 云函数验收

1. 小程序首次进入输入昵称、目的地创建旅行。
2. 第二台设备/第二个微信账号通过邀请码加入。
3. 验证收藏、行程、账单、任务、旅行建议、同行状态同步。
4. 在 uniCloud 控制台查看 `withus_trips` 等集合写入。
5. 重启云函数或重新进入小程序，确认数据仍在。

## 7. 必须如实记录的边界

- 未配置 AppID 时，`project.config.json` 会生成 `touristappid`，微信开发者工具不能导入。
- 未登录 DCloud 或未关联服务空间时，不能上传云函数。
- 云函数上传成功不等于真机验收；仍需真机预览、域名/隐私协议、微信审核。
- 正式上线需要 HTTPS、合法域名、隐私协议、用户授权和运维监控；本轮只做课堂预览范围。

## 8. 双人体验版（已上传）

已通过微信开发者工具 CLI 上传开发版本：

- 版本：`1.0.0`
- 描述：`WithUs 双人联机测试版`
- AppID：`wxbce833d891728df3`

在微信公众平台完成：

1. 管理 → 版本管理 → 开发版本，找到 `1.0.0`，点击「选为体验版」。
2. 管理 → 成员管理 → 体验成员，添加同伴微信号。
3. 在版本管理生成体验版二维码，两人分别扫码。

预览二维码只适合开发者本人，体验版才是双人测试的稳定入口。
