# WithUs v3.0

多人旅行微信小程序，使用 uni-app、Vue 3 和 uniCloud。保留山海落日封面、飞机邮戳与中文导航。

## 这一版

- 旅行助手支持输入想法、粘贴攻略正文、核对账单。行程时间轴中的候选建议可展开、替换、收藏或略过，确认加入后才同步。
- 多账号邀请协作、成员管理、任务、行程体检、交通时间冲突检查、费用分摊及结算。
- 公开资料按目的地检索，结合已排行程和可用时段筛选建议。中文维基导游、Travel Stack Exchange 及厦门轮渡官网的可用性取决于网络。航线公告不代表实时余票。

## 本地运行

使用 Node.js 24，在本目录执行 npm ci，再运行 npm test。两个终端分别执行 npm run dev:api 和 npm run dev:h5，打开 http://localhost:5174/。本地服务使用 SQLite，数据存放在 server/data，和云端相互独立。

## 微信小程序

1. 用 HBuilderX 导入解压后的 v3.0 目录，先安装依赖。请勿导入仓库根目录。原微信 AppID 需要项目开发者权限，使用个人项目时请在 src/manifest.json 修改。
2. 联网模式请关联自己的支付宝云空间，名称 withus。若使用其他名称，请同步修改 vite.config.js 的空间判断。部署 uniCloud-alipay/database 和 uniCloud-alipay/cloudfunctions/withus，配置微信 request 合法域名。
3. 在 HBuilderX 选择运行到微信开发者工具，联调远端时选择云端云函数。手动导入开发构建时选择 dist/dev/mp-weixin。仓库不附带 dist、密钥或预览码。
4. 两个账号需连接同一后端，创建旅行后通过邀请码加入。

## 可选服务端配置

在 withus 云函数设置 WITHUS_MODEL_URL（完整 HTTPS 聊天补全地址）、WITHUS_MODEL_NAME 和 WITHUS_MODEL_KEY。模型不可用时仍可使用手动行程、规则体检和账本。

可选配置 WITHUS_BOCHA_KEY 启用博查网页检索，使用前核对服务额度。仅使用公开索引摘要，不保证能找到小红书笔记，不读取登录内容。未设置此密钥时仍可尝试免密钥来源。现有检索开关沿用 Travel Stack Exchange 文案，同时控制补充检索。中文来源在建议依据中查看。

## 验证范围

96 项 Node 测试通过。微信开发者工具调用支付宝云函数时，厦门轮渡官网资料与行程冲突过滤验证通过。中文维基导游在本地网络检索到厦门和东京条目，云端未确认命中。博查返回及小红书链接筛选仅用测试数据验证。
