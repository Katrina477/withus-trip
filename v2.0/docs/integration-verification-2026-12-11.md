# 2026-12-11 整合验证（进行中）

- 用户提供 AppID wx3c67d424754a8ecc，已配置到 src/manifest.json。
- HBuilderX 5.34 实际 CLI 编译并启动微信开发者工具成功；修复 manifest 缺少 vueVersion=3。
- Node 基础/后端测试 58/58 通过。
- 独立 H5 验收地址 http://127.0.0.1:5178，独立 API http://127.0.0.1:8791/api，SQLite server/data/integration-verification.sqlite。
- 两个独立浏览器上下文、不同账号/用户 ID：注册、创建、邀请码加入、账单同步、指定成员分摊编辑、退出重新登录身份恢复通过（Playwright integrated-accounts.spec.js，首个通过版本 8.1s）。正在扩展收藏与行程断言。
- 小程序实际页面自动化尚未通过：CLI auto 未就绪；新版 wechatide 接口等待用户授权 codex。taskId auth_2f499f116782b6fae2ca27ad319dfee01d69b10f1125a404，最后 pending，已查3次。
- 尚未完成手机真机联网，不应将 HBuilderX 启动开发者工具成功等同于真机协作通过。
- 未开通/绑定 uniCloud，现有 Node 后端可独立运行。小程序默认 127.0.0.1:8787 只适合本机模拟器，手机必须配置局域网开发电脑地址或部署 HTTPS 后端。

## 最新补测
扩展双独立浏览器测试 1/1 通过（11.8s），覆盖收藏、独立点赞、行程同步、指定成员账单及身份恢复。微信模拟器实际 wx.request 双账号测试通过6项（scripts/verify-mp-network.cjs），明确为同一模拟器顺序调用，不是双设备UI测试。新发布构建自动化端口9421成功，登录页截图 mp-runtime.png。旧 dev 窗口新版工具接口仍初始化超时，已用发布构建官方自动化完成实际运行取证。局域网服务现已启动 http://192.168.1.100:5174；操作见 two-phone-guide.md。真机仍未验证。
