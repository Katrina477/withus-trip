# WithUs v2.0

基于 uni-app、Vue 3 和 uniCloud 的多人旅行小程序。支持独立账号、邀请加入、成员管理、收藏点赞、行程体检与确认、任务认领、费用分摊和结算。

## 运行

使用 Node.js 24，在 v2.0 目录执行 npm ci。运行 npm test 做基础验证。

- 微信小程序：通过 HBuilderX 导入本目录，运行到微信开发者工具。本机示例可直接体验。
- 联网模式：关联自己的支付宝云空间 withus，部署 uniCloud-alipay/database 及 cloudfunctions/withus，配置微信 request 合法域名，再通过 HBuilderX 编译。使用其他空间名称时同步调整 vite.config.js。原项目 AppID 仅限有权限的成员使用。
- 本地联调：两个终端分别执行 npm run dev:api 和 npm run dev:h5。默认本地数据库位于 server/data，本仓库不含账号、数据库快照及云空间凭据。
- 课堂演示：[双人旅行脚本](docs/demo-script.md)。其余验证记录为阶段性历史材料。

旅行期间默认打开当天行程。计划日期过后进入行程回顾，只有主动结束才将旅行设为只读。行程体检支持规则分析，结算不涉及支付。
