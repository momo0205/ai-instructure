# Codex 派发与 Review 分类框架

本目录用于将 `ai-instructure` 工作区内的项目、历史研究线索与后续待办统一组织为**面向 Codex 派发（Dispatch）与独立审阅（Review）的项目组框架**，同时预留外部对话记录（如后续导出的 Gemini 历史对话与任务）的归档入口。

## 已接通的实际留档

任务执行与记录复用 Evidence Lab 的 CLI，不在本目录另建通信服务或第二份运行数据库。

- [当前 M2 协作索引](../../04-applications/evidence-lab-v2/private/collaboration/selection/index.md)和[首轮诊断](../../04-applications/evidence-lab-v2/private/collaboration/m2/index.md)可查看真实派发、原始答复、执行结果和采纳决定。记录位于本机私有目录，其他机器需显式同步或提供材料。
- [留档命令与桌面桥接说明](../../04-applications/evidence-lab-v2/README.md)：CLI 自动留档；Gemini 桌面端按准备、实际发送、答复导入分开记录。
- [当前任务状态](BACKLOG.md)记录 M1 网站上线、旧 Lab 归档以及 M2 结构化选优审计的独立采用和复用。

新 Gemini 会话只有在具备权限并实际读取这些文件时，才能获得上下文；目录存在本身不等于消息已经送达。桌面答复导入不等于建议已被采纳。

> 核心原则：不破坏根目录 `AGENTS.md` 与 `projects.yaml` 的现有契约；本框架作为任务路由与审阅协作层，所有项目事实仍以 `projects.yaml`、各子项目文档及 `.memory/ledger.jsonl` 为准。

## 目录结构

| 文件 | 用途 |
| --- | --- |
| `README.md` | 项目组分类体系、派发与 Review 规则、外部记录导入规范 |
| `registry.yaml` | 机器可读的项目组路由表（含未补登 `projects.yaml` 的增量项目标记） |
| `BACKLOG.md` | 基于当前工作区现有资料整理的待派发与待 Review 任务池 |
| `TEMPLATES.md` | 标准化 Codex 派发单（Dispatch Brief）与审阅单（Review Brief）模板 |

## 项目组分类（G1–G6）

按任务性质、技术栈和审阅重点，将工作区现有 21 个已登记项目及近期新增目录归为 6 个项目组：

| 项目组 | 定位 | 包含项目 / 路径 | 典型 Codex 任务 |
| --- | --- | --- | --- |
| **G1 · 核心应用与实验平台** | 自主研究系统、证据链路与可复现实验工程 | `04-applications/evidence-lab-v2`、`04-applications/agent-evidence-lab` | 协议/Runner 实现、TDD 测试补齐、实验包离线复算与独立代码 Review |
| **G2 · 专题研究与内容实验室** | 论文精读、AI 工程选题、概念实验室与技术文章 | `03-research/weekly-2026-12-19`、`03-research/ai-concepts-2026-12`、`03-research/jev-decision-lab`、`03-research/paper-deep-dive`、`03-research/review-bottleneck`、`03-research/magpie-loop-structure`、`03-research/ai-infra`、`03-research/rea-investigation`、`03-research/claude-code-*` | 论文数据复算、防泄题实验设计、稿件事实/逻辑 Review、交互回放验收 |
| **G3 · 投研工具与量化策略** | A 股回测、财务学习站、Mira 服务端与交易工具 | `04-applications/investment-research/a-stock-strategy`、`finance-ironmao`、`mira-server`、`mira-automation`、`Mira`、`a-stock-data`、`04-applications/gridbot` | 策略回测脚本、数据校验、前端/API 维护（注意第三方子模块只读边界） |
| **G4 · 客户端与移动端** | Mira 多端客户端（Flutter / Android / PWA） | `05-mobile/mira-flutter`、`mira-client`、`mira-pwa`、`apk-project`（已归档） | Flutter 功能开发、接口联调、静态检查与代码 Review（本地构建按规范在终端执行） |
| **G5 · Agent 工具链与工作区治理** | 技能框架、跨 Agent 记忆、多 Agent 协作与工程治理 | `superpowers`、`02-agent-tools/skills-repo`、`drawio-generator`、`.memory/`、`home/`、`projects.yaml`、`bootstrap.sh`、AI 工作室协作方案 | 项目清单同步、工作区清理、监控/调度方案 Review、Skill 与工具迭代 |
| **G6 · 基础设施与运维参考** | VPS/VPN 部署手册、订阅与模型接入调研 | `01-infrastructure/*`、`03-research/agy-pro-subscription.md`、`03-research/priceai-antigravity.md` | 文档核查、脚本复现、配置安全与口径 Review |

> **特殊隔离说明（`investment-team`）**：`04-applications/investment-research/investment-team` 属于个人投研入口，按根目录 `AGENTS.md` 走独立投研协议，其 `private/` 目录**严禁**纳入本框架的通用派发上下文、公共记忆或外部模型审阅。

## 派发与 Review 协作规则

1. **两类任务严格区分**
   - **Dispatch（派发执行）**：明确写入范围、禁止触碰目录、TDD 验收命令与交付物形态；涉及代码改动或并发写时，遵循 `AGENTS.md` 使用独立 worktree + 短命分支。
   - **Review（独立审阅）**：只读检查为主，聚焦正确性、边界条件、实验防泄题、数据一致性与安全合规，按 `Blocker / Major / Minor / Suggestion` 分级输出结论，不顺手混改无关代码。
2. **敏感与只读红线**
   - 严禁向派发单或外部模型传入 `.env`、`key.properties`、`*.keystore`、真实账号凭据及 `investment-team/private/` 内容。
   - 第三方上游子模块（`Mira`、`a-stock-data`）只读参考，自有脚本改动落在 `mira-automation/` 或独立应用目录。
   - 子模块指针不在单步任务中频繁提交，等阶段性合并时统一更新。
3. **记忆回写约定**
   - 任务完成或 Review 形成关键结论后，按 `AGENTS.md` 写入 `.memory/ledger.jsonl`（格式：`【项目组/模块】做了什么。关键决策：…。踩坑：…`），提交走 `./scripts/mem-commit.sh`。

## 后续导入 Gemini 历史对话与任务的流程

当后续获取到 Gemini 导出的历史对话（如 Google Takeout、Markdown/JSON 导出或手动整理的会话片段）时，按以下流程归档：

1. 将原始脱敏记录放入 `docs/sessions/gemini/YYYY-MM-DD-<topic>.md`。
2. 过滤一次性闲聊与已过时试错，仅保留有延续价值的**架构决策、实验设计、未完待办、踩坑结论**。
3. 按 `G1–G6` 归类：
   - 持续性结论 → 追加至对应子项目文档或 `.memory/ledger.jsonl`；
   - 可执行/待审阅事项 → 登记到本目录 `BACKLOG.md` 并套用 `TEMPLATES.md` 派发给 Codex。
