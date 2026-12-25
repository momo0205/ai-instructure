# DeepSeek Super-agent 离线回放

同一句“把副标题改成‘浏览网页’”，在普通讨论、直接交办和任务原讨论串里，会留下哪些不同的记录？这个实验用固定版本的 Super-agent 运行时重放五个场景，再查看决策、任务和执行批次。

## 运行

在工作区根目录执行。需要 Git、Node.js 22.19 及以上的 22.x 或 24 及以上版本，以及 pnpm 11.7.0。每次运行都会联网准备临时检出和锁定依赖。日志走标准错误，五个场景的断言通过后才输出 JSON。

```bash
node 03-research/superagent-replay/run.mjs
```

验收测试也从临时检出跑完整入口。

```bash
node --test 03-research/superagent-replay/replay.test.mjs
```

## 读一份真实输出

[example-trace.json](example-trace.json) 记录一次实际回放。模型提交的分类和规则评估是预设输入，飞书、GitHub 和执行会话由上游夹具模拟。真实 Runtime 写入决策、任务与执行批次，并向模拟执行会话投递消息。重启用例在同一测试进程内停止 Runtime，再用同一个 SQLite 状态目录创建新实例。

| 场景 | 样本中的可查记录 |
| --- | --- |
| 普通讨论 · 观察模式 | 决策为 `ignore`，原因码为 `observed`，`wouldAccept: true`，任务列表为空。 |
| 普通讨论 · 自动接单 | 决策为 `accept`，新任务的 Mandate 显示 `inferred` 并记录规则 `copy`。 |
| 观察模式 · 获准人员直接交办 | `trigger.addressed` 为 `mention`，决策为 `accept`，Mandate 的授权路径为 `addressed`。 |
| 原讨论串里的补充 | 原任务的执行会话收到消息，`evaluationId` 为空，新增决策和任务数都为零。 |
| 执行中重开 Runtime | 保留任务 ID，旧批次以 `hostRestarted` 结束，新批次进入 `running`，执行会话收到恢复说明。 |

```mermaid
flowchart LR
    Before["任务 aeefe9cc<br/>批次 e27bbc2f · running"]
    Restart["停止 Runtime<br/>重开同一 SQLite 状态目录"]
    After["任务 aeefe9cc<br/>批次 e27bbc2f · ended<br/>批次 eb06c273 · running"]
    Before --> Restart --> After
```

图中的 ID 取自样本并缩写。复核时用 JSON 中的完整 ID 确认任务与批次的关系。

[固定版本的上游夹具](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/tests/runtime.spec.ts) · [本实验场景](replay.fixture.ts)
