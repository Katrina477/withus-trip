# WithUs 联网 MVP Implementation Plan

目标：保留现有UI与算法，增加服务端认证、旅行共享、权限隔离和模型辅助分析。优先uniCloud部署；无凭证时使用同一服务核心的本地HTTP/持久数据库验证，明确不等于云端部署。

- [ ] 备份稳定源码，检查HBuilderX、微信与云端配置。
- [ ] 云函数业务核心：注册/登录、会话、旅行创建/邀请码加入、读取、版本校验保存；团队归属验证与字段白名单。
- [ ] 独立私密反馈，公开前主动授权；服务端草稿确认/应用/撤销，不能通过普通保存伪造确认。
- [ ] uniCloud事务数据库适配及本地持久化HTTP适配，共用核心；写权限、并发、两账号测试。
- [ ] 前端storage代理兼容在线旅行；在线缓存不覆盖演示，联网面板登录/创建/加入/刷新/提交，禁止模拟身份切换。
- [ ] 服务端模型适配（单次AI辅助分析，无自主工具循环），超时/限额/校验/规则回退；只在服务端配置密钥。
- [ ] 两独立浏览器账号验收、原有测试、H5/微信构建及部署文档。

接口约定：POST /api，JSON {action, token, ...args} -> {ok:true,data} 或 {ok:false,error,code}。行动名 register/login/logout/createTrip/joinTrip/listTrips/getTrip/saveTrip/submitFeedback/getFeedback/publishFeedback/analyze/confirmProposal/applyProposal/undoProposal。身份由token决定。

共享旅行保留旧字段布局（favorites/itinerary/bills/tasks/proposals），服务端额外version用于CAS。users、sessions、trips、private_feedback、agent_logs独立；成员及共享业务集合合并到trips单文档以保证原子版本写入。私密原文永不加入旅行快照。saveTrip仅允许共享业务字段，不接受成员/公开提案/确认/undo伪造。

## 当前执行状态（2026-12-05）

本地真实后端、前端适配、私密隔离、规则草稿权限及模型服务端适配已完成；38项基础/服务端测试、7组浏览器测试以及双端构建通过。用户选择先完成本地后端验证。uniCloud开通绑定、真实模型Key和微信AppID仍未提供，不标记已部署或真实模型调用成功。详见 docs/verification.md。
