# Codex 待派发与待 Review 任务池

更新日期：2026-12-25

数据来源：本工作区 `projects.yaml`、`README.md`、`.memory/ledger.jsonl`、`04-applications/evidence-lab-v2/WORK.md`、`03-research/weekly-2026-12-19/README.md`、`03-research/ai-concepts-2026-12/README.md`。

状态说明：`Ready`（可直接派发）｜`In Progress`（执行中）｜`Done`（已完成）｜`Archived`（退出当前路线）｜`Blocked`（存在前置依赖）｜`Review`（待独立审阅）｜`Backlog`（备选排期）。历史待办不等于当前授权；派发前核对项目最新进度。

## G1 · 核心应用与实验平台

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G1-01 | Dispatch | Done | `evidence-lab-v2` | 完成一次受监督的 M2 工具改进和继承，仅用于结构化选优审计 | [研究包与决定](../../04-applications/evidence-lab-v2/studies/m2_selection/README.md) | 独立进程生成两版源码，R2 通过四项选版、六项封存各三轮及新研究匿名复核；默认复用已验证。通用自主选题未实施 |
| G1-02 | Review | Done | `evidence-lab-v2` | 已接入 notes 并完成旧入口归档 | Sites 第 40 版，提交 `4e179beb3f006beb4e4080e69f86474f62b043f4` | 420 项测试通过；线上 10 页及 10 项下载/图示核对通过；[研究页](https://notes.ironmao.com/topics/rsi/document-lookup)，概念实验室保留 |
| G1-03 | Dispatch | Archived | `agent-evidence-lab` | 旧版三阶段验收待办退出当前路线，不再自动派发 | 用户要求归档旧 Lab；Sites 第 40 版已执行 | [历史记录](https://notes.ironmao.com/archive)保留；归档不表示旧待办已通过验收 |
| G1-04 | Review | Done | `evidence-lab-v2` | 研究同分规则如何影响内层搜索 | [512 对轨迹](https://notes.ironmao.com/topics/rsi/trajectory) | 平均收益没有实用差别。原定两路审阅未完成，另一次独立复查未找到工具缺陷；继续用 R2 |
| G1-05 | Dispatch | Ready | `evidence-lab-v2` | 重跑外层搜索 | [上一轮取舍](../../04-applications/evidence-lab-v2/studies/trajectory-run/decisions.md) | 观察搜索半径与最终质量，不预设一定改代码 |

## G2 · 专题研究与内容实验室

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G2-01 | Dispatch | Ready | `weekly-2026-12-19` | 补齐工程线案例：Magpie `agy-tui` 限流按模型隔离分析 + Harness 三文件上下文循环交互演示 | `weekly-2026-12-19/README.md` | 严格区分论文特定配置与 DSH 真实故障率；提供可复现脚本或回放数据 |
| G2-02 | Review | Ready | `ai-concepts-2026-12` | 审阅 SearchEvo 失败归因与 Freehand 工作流对照实验方案（重点查防泄题与指标口径） | `ai-concepts-2026-12/README.md`；ledger 2026-12-14 | 确认旧版导出文件不含修复版提交历史与验收答案 |
| G2-03 | Dispatch | Backlog | `jev-decision-lab` | 推进 Jev 正式实测与保留集对照（补齐 Laya 20 条校准样本之外的留出评估） | ledger 2026-11-19 / 11-30 | `uv sync && pytest` 通过；明确划分校准集与保留集 |
| G2-04 | Dispatch | Backlog | `weekly-2026-12-19` | 概念实验室新专题：Skills 验收（SP-Fix 逐项核对对照）与 Agent 记忆生命周期（写入/读取/排序/撤销） | `weekly-2026-12-19/README.md` | 串联可复跑案例后再独立开栏目 |

## G3 · 投研工具与量化策略

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G3-01 | Dispatch | Blocked | `a-stock-strategy` / `home/experiments/breadth` | 补齐 2015–2023 长样本市场宽度数据并重跑确认性检验 | ledger 2026-10-24 / 10-26 | **卡点**：需先配置 `TUSHARE_TOKEN` 或确定替代数据源；固定组合先检验，禁止扫阈值 |

## G4 · 客户端与移动端

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G4-01 | Review | Backlog | `mira-flutter` | 若计划公开发布，复核并更换历史曾在本机明文出现的旧签名密钥 | `README.md` 已知债务 #3 | 密钥与 `key.properties` 仅留本机，不入库 |

## G5 · Agent 工具链与工作区治理

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G5-01 | Dispatch | Ready | `workspace-governance` | 同步 `projects.yaml` 与 `README.md`：补登 `evidence-lab-v2` 及 `03-research/` 下 6 个新增目录/文档 | `registry.yaml` 与 `projects.yaml` 差集 | 保持 `projects.yaml` 格式一致，核对各项目 `kind`/`state`/`run` 字段 |
| G5-02 | Review | Ready | `workspace-governance` | 清理父仓混合未提交修改，核对独立 worktree 文档与本地追加的 `.memory/ledger.jsonl` 同步策略 | ledger 2026-12-21 | 严格遵守并发写规则，不误删未提交实验产物 |
| G5-03 | Review | Blocked | `workspace-governance` | AI 工作室三视图监控与常驻 Mac / 外部节点互查方案审阅 | ledger 2026-12-21 | **卡点**：需先补齐常驻 Mac 实际服务清单并验证 Tailscale 连通性 |
| G5-04 | Dispatch | Backlog | `workspace-governance` | 统一 6 个「独立克隆 + 子模块登记」双形态项目的仓库管理方式 | `README.md` 已知债务 #4 | 先出迁移方案并 Review，再分批执行 |

## G6 · 基础设施与运维参考

| ID | 类型 | 状态 | 项目 | 任务概述 | 来源依据 | 验收/前置说明 |
| --- | --- | --- | --- | --- | --- | --- |
| G6-01 | Review | Backlog | `antigravity-notes` | 定期复核 `agy` CLI 参数限制（如 `--disable-slash-commands` 与 `--mode plan` 冲突）与工作目录权限隔离清单 | ledger 2026-12-21 | 仅使用官方 CLI 协作，禁止作为原始模型代理 |

## 外部导入占位（待补充 Gemini 历史记录）

- 待导入源：导出后的 Gemini 历史对话 / 任务记录（预计归档至 `docs/sessions/gemini/`）。
- 导入后动作：按 `G1–G6` 拆解增量任务补充到上表，并将跨项目结论写入 `.memory/ledger.jsonl`。
