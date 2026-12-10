# WithUs 部署与双设备测试

更新：2026-12-09。先在同一 Wi-Fi 下完成双设备 H5 测试，再决定是否购买服务器。本文是操作指南，不表示公网部署、微信预览或真机验收已经完成。

## 1. 同一 Wi-Fi：当前最省成本的测试方式

电脑安装 Node.js 24，项目目录执行：

```powershell
npm ci
npm run dev:lan
```

该脚本同时启动 API 与 H5，推导本机私网 IPv4 的浏览器来源白名单。保持终端运行。两台手机连接与电脑相同的 Wi-Fi，浏览器打开终端打印的 WLAN 地址；本次电脑 WLAN 地址是 **http://10.32.73.32:5174/**。地址会随网络变化，请以启动输出和 `ipconfig` 的 WLAN IPv4 为准，勿使用 VPN 虚拟网卡的 `198.18.0.1`。

H5 的联网地址保持 `/api`：手机访问电脑的 5174 端口，由 Vite 转发到电脑的 `127.0.0.1:8787`。手机里的 `127.0.0.1` 是手机自身，不能填作电脑 API。API 无需开放到局域网，也无需开放 8787 入站端口。局域网 HTTP 仅用于可信网络临时测试；正式公网访问使用 HTTPS。

打不开页面时依次检查：电脑是否休眠、终端是否仍运行、地址是否变化、两设备是否同一网络、校园网/访客 Wi-Fi 是否隔离客户端。隔离网络可改用两设备均加入的个人热点。端口被占用时先停止旧服务；项目使用固定 5174，不会自动换端口。

### Windows 防火墙（仅在确实阻断时）

本次 WLAN 被 Windows 标为 Public。不要关闭防火墙，也不要无条件给所有网络放行 Node。可以在管理员 PowerShell 创建仅限当前 WLAN 本地地址、同子网来源、5174 端口的临时规则（下面命令是待操作说明，本文没有执行它）：

```powershell
New-NetFirewallRule -DisplayName 'WithUs LAN 5174 temporary' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5174 -LocalAddress 10.32.73.32 -RemoteAddress LocalSubnet -Profile Public
```

若网络配置文件或 IPv4 已改变，相应调整 `-Profile`、`-LocalAddress`；可以将 `-RemoteAddress` 进一步缩小为两台测试手机的实际 IP。结束测试后删除此规则：

```powershell
Remove-NetFirewallRule -DisplayName 'WithUs LAN 5174 temporary'
```

### 双设备验收记录

两台设备分别注册账号，A 创建旅行并分享邀请码，B 加入同一旅行；A 修改并同步，B 刷新确认；两端同时编辑时确认旧版本不会覆盖新版本；分别刷新网页检查登录恢复，退出后再次刷新确认已退出。断网编辑后恢复网络，确认未提交修改仍可重试。记录机型、浏览器、操作和结果。**这些真机步骤目前待实测，构建成功不能替代它们。**

## 2. 低成本公网方案如何选

| 方案 | 适合情况 | 成本与限制 |
| --- | --- | --- |
| 现有电脑 + 同 Wi-Fi | 课堂演示、两台手机验收 | 不新增托管费用；电脑需开机，仅网络内可用 |
| 一台有持久磁盘的 Linux 云服务器 + Caddy | 希望保留现有 Node/SQLite，少量成员公网使用 | 需要服务器、域名及备份预算；自己维护更新与备份，改造最少 |
| 支持持久磁盘的托管 Node 服务 | 希望减少系统维护 | 核对磁盘、休眠、流量和区域费用；仍须同域提供 H5 和 `/api` |
| uniCloud | 已有服务空间，愿意切换数据库与部署方式 | 仓库有适配代码，但需要绑定空间、部署云函数和数据库；不必为当前测试立即迁移 |

不要把当前 SQLite 文件放到临时文件系统。以 Render 为例，其免费 Web 服务不能附加持久磁盘，文件会随重启/重新部署丢失；持久磁盘需符合付费服务条件。纯静态站点也不能运行本项目 Node API。[Render 免费服务说明](https://render.com/docs/free)、[持久磁盘说明](https://render.com/docs/disks)。本文不承诺价格、免费额度或购买任何服务。

## 3. 推荐公网拓扑：一个 HTTPS 域名

`浏览器 → https://你的域名 → Caddy → 静态 H5 / 本机 API → 持久 SQLite`

使用 Node.js 24（后端依赖内置 `node:sqlite`，无需另外安装 SQLite npm 模块）。参考 [Node.js 24 SQLite 文档](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html)。前端安装锁定依赖并构建：

```sh
npm ci
npm run bundle:server
npm run build:h5
```

发布 `dist/build/h5/` 为静态站点目录，例如 `/srv/withus-web`。后端保留 `server/` 与 `uniCloud-alipay/cloudfunctions/withus/` 的相对位置，例如代码根目录 `/opt/withus`；不能只上传 `server/index.cjs`。运行入口为 `node /opt/withus/server/index.cjs`。Node API 不提供静态页面。

服务器环境变量示例（由 systemd/托管平台注入；代码不会自动读取普通 `.env` 文件）：

```ini
NODE_ENV=production
PORT=8787
WITHUS_HOST=127.0.0.1
WITHUS_DB=/var/lib/withus/withus.sqlite
WITHUS_ALLOWED_ORIGINS=https://withus.example.com
WITHUS_COOKIE_SECURE=true
```

将示例域名替换为自己的域名；白名单是完整 origin，不含路径、结尾斜杠，多个以逗号分隔。生产环境会拒绝缺少白名单或含非 HTTPS 来源的配置，并强制 Secure Cookie；不能用 `WITHUS_COOKIE_SECURE=false` 关闭生产保护。API 服务用户需拥有数据库目录写权限；使用一个 API 实例和本地持久磁盘，避免将 SQLite 放在共享网络文件系统或多个容器各自的临时层。

配置进程管理器使 API 随系统启动、失败重启；使用专用低权限用户，工作目录 `/opt/withus`，启动命令如上，环境文件仅管理员可读。域名 DNS 指向服务器，公网只开放站点所需 TCP 80/443，SSH 限管理员来源，8787 保持回环监听。下面 Caddyfile 保留 `/api` 路径，其他请求提供 H5：

```caddyfile
withus.example.com {
    handle /api {
        reverse_proxy 127.0.0.1:8787
    }
    handle {
        root * /srv/withus-web
        try_files {path} /index.html
        file_server
    }
}
```

Caddy 可自动申请与续期 HTTPS 证书，前提是域名与网络条件正确。部署前用 `caddy validate --config /etc/caddy/Caddyfile` 校验，随后由系统服务加载。参考 [自动 HTTPS](https://caddyserver.com/docs/automatic-https)、[反向代理](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)、[静态文件服务](https://caddyserver.com/docs/caddyfile/directives/file_server)。

H5 不设置跨域 API 地址，保持 `/api`，使用 `HttpOnly; SameSite=Strict` 会话 Cookie，生产加 `Secure`。验证登录响应设置 Cookie、响应 JSON 不返回 H5 token、刷新可以恢复会话、退出清除会话。不要把开发用 Vite 5174 服务当正式站点。

## 4. 配置与数据保存

| 配置 | 用途 |
| --- | --- |
| `NODE_ENV` | 正式部署设 `production` |
| `PORT` / `WITHUS_HOST` | 默认 8787 / `127.0.0.1` |
| `WITHUS_DB` | 默认 `server/data/withus.sqlite`；生产改为持久磁盘绝对路径 |
| `WITHUS_ALLOWED_ORIGINS` | 允许的浏览器来源，逗号分隔；须包含实际访问的协议、主机与端口 |
| `WITHUS_COOKIE_SECURE` | 开发环境可显式启用 Secure；生产始终启用 |
| `WITHUS_PROXY_TARGET` | Vite 开发代理上游，默认 `http://127.0.0.1:8787`；改 API 端口时同步调整 |
| `VITE_WITHUS_API_URL` | 前端构建配置：H5 留空使用 `/api`；微信使用公开 HTTPS API 完整地址 |
| `WITHUS_MODEL_URL` | 可选，服务器调用的 HTTPS 模型接口完整 URL |
| `WITHUS_MODEL_NAME` / `WITHUS_MODEL_KEY` | 可选，服务端模型名称与密钥；未配置时回退规则建议 |

模型密钥只注入服务端，不写 `VITE_*`、`src/`、提交记录或小程序包。当前模型适配器使用兼容 Chat Completions 的 JSON 请求，不配置模型也可完成协作测试。当前没有文件上传功能，不需要对象存储桶或 uploadFile 域名。

SQLite 开启 WAL，运行中只复制 `.sqlite` 可能漏掉尚在 `-wal` 的数据。使用 SQLite 官方在线备份接口或 `VACUUM INTO` 生成一致快照，或者停止 API 后备份数据库及仍存在的 WAL 等配套文件；不要运行中手动删除 WAL。备份放到独立位置并限制访问，定期在隔离目录恢复验证。参考 [SQLite 在线备份](https://sqlite.org/backup.html)。更新代码前先备份，数据库放在发布目录之外，避免重新部署覆盖。

## 5. H5 与微信小程序是不同验收阶段

1. **H5 构建**：`npm run build:h5` 只证明生成网页产物；仍需浏览器与双设备验证。
2. **微信编译**：在 `src/manifest.json` 的 `mp-weixin.appid` 填入真实小程序 AppID（当前为空），然后构建。`__UNI__WITHUS` 不是微信 AppID。
3. **开发者工具运行**：导入 `dist/build/mp-weixin`，检查页面与网络请求。现有 `urlCheck: false` 只是开发配置，不能视为正式网络验收。
4. **真机预览/体验**：提供可用 HTTPS 后端，在小程序管理后台配置对应 `request` 合法域名，用有权限的微信账号预览。手机不能通过 `127.0.0.1` 连接电脑；微信原生端也不使用 H5 的 `/api` 相对地址。

微信构建前在 PowerShell 临时设置实际 API 地址：

```powershell
$env:VITE_WITHUS_API_URL='https://withus.example.com/api'
npm run build:mp-weixin
Remove-Item Env:VITE_WITHUS_API_URL
```

该值是构建时配置，修改后必须重新构建；清除变量可避免下一次 H5 构建误用绝对 API 地址。小程序端目前会话 token 仅保存在内存中，不能把 H5 刷新恢复 Cookie 的结果直接套用于微信重新启动。

平台步骤参考 [uni-app CLI 运行与发布](https://uniapp.dcloud.net.cn/quickstart-cli.html)；微信网络要求以[微信官方网络文档](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html)及实际后台提示为准（本次检索工具未能读取该官方页面）。真实 AppID、后台域名设置、开发者工具运行、真机预览和正式审核均应单独记录，不能由编译成功推断已完成。

如以后选择 uniCloud，按 `server/README.md` 导入数据库 schema、绑定服务空间并部署 `withus` 云函数，再将连接方式设为 `unicloud`；这属于另一次部署迁移，不是本指南 Node/SQLite 路径的必要步骤。
