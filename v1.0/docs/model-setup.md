# 服务端 AI 辅助分析配置

WithUs 的模型能力是 **AI 辅助分析**：一次服务端请求生成中立的讨论建议，不是自主 Agent。模型没有工具，也不会循环规划、代成员确认或直接修改行程。模型建议仅供参考，实际行程调整继续走服务端草稿校验和全员确认流程。

## 云函数环境变量

在部署 `uniCloud-alipay/cloudfunctions/withus` 的服务端运行环境配置以下变量，并重新部署/启动云函数：

| 变量 | 内容 |
| --- | --- |
| `WITHUS_MODEL_URL` | 服务商提供的完整 HTTPS Chat Completions 接口地址，例如 `https://your-provider.example/v1/chat/completions`；不是基础 URL |
| `WITHUS_MODEL_NAME` | 支持 Chat Completions JSON 输出模式的模型标识 |
| `WITHUS_MODEL_KEY` | 服务端 API 密钥 |

不要把密钥放进 `VITE_*` 变量、前端源码、提交记录、截图或日志。适配器使用 Node 内置 `https`，无新增依赖，适用于 Node 18 运行环境。URL 不接受 HTTP、嵌入凭据或片段，不跟随重定向。兼容服务必须支持 `max_tokens` 和 `response_format: { type: "json_object" }`，并返回 `choices[0].message.content` 中的 JSON 字符串及 `finish_reason: "stop"`。不兼容时明确回退，不假装已调用成功。

## 接口与限制

`require('./model.cjs')` 导出两个异步方法：

- `analyze({ trip, day, rules })`：读取指定日的活动标题、时间、类型和已填交通时间，并发送目的地、旅行天数、活跃成员数量、预算上限/已支出和限长后的规则问题、未知项、活动数量及总时长。不会发送成员姓名、账号、私人备注、确认名单、令牌或完整行程对象。
- `proposal({ text })`：把反馈转成待讨论的中立建议。用户提交此反馈时，其文本会发给已配置的模型服务商。

返回 `{ text, source: 'model' }`，或者 `{ text, source: 'rules', reason }`。本版本只接收文本，不接收模型生成的草稿、活动、确认、执行命令或授权字段。调用端应显示来源，使用普通文本渲染，不能把建议当作执行指令。固定系统提示要求忽略反馈中的指令；权限安全仍由服务端操作校验保证，不能依赖提示词保证内容绝对正确。

每次调用最多一次 HTTPS 请求，8 秒总时限，700 个输出 token 上限；适配器反馈最多 4000 字符（业务接口收紧为 500 字符），分析最多 60 个活动，序列化输入最多 16000 字节，响应最多 65536 字节，建议最多 1200 字符。响应缺失、JSON 错误、额外字段、截断、超限、超时或网络错误都会回退为固定的中立建议，不复述输入、不返回错误正文或密钥。

`reason` 值：`not_configured`、`input_limit`、`timeout`、`response_limit`、`invalid_response`、`unavailable`、`private_echo`。`source: 'rules'` 表示当前文字来自确定性回退，不能标记为真实模型结果。

## 验证

运行 `node --test tests/model-provider.test.js` 验证请求约束、错误处理及回退；运行 `npm test` 检查项目单元测试。测试通过注入传输函数，不消耗 API 额度，不代表真实服务商已连通。

真实验收需在云函数环境中配置有效变量，发起一次分析和一次反馈建议，确认返回 `source: 'model'`，然后移除配置或模拟服务不可用，确认界面显示规则回退。没有实际密钥和部署环境时，只能报告本地适配器测试通过，不能声称真实模型调用已验收。

测试可使用 `createProvider({ env, request, timeoutMs })`。注入的 `request({ url, headers, body, signal })` 返回原始响应 JSON 字符串；生产默认使用内置 HTTPS 传输，`timeoutMs` 不能超过 8000。
