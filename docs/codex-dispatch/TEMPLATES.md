# Codex 派发与 Review 标准模板

用于向 Codex 派发具体任务或发起独立 Review。每次派发前先在 `registry.yaml` 确认项目组、验证命令与红线约束。

## 1. 任务派发单（Codex Dispatch Brief）

```markdown
## [Dispatch] <任务ID> <一句话目标>

- **项目组**：<G1–G6> / <project_id>
- **工作目录**：<项目路径，若需并发写请注明独立 worktree 与短命分支名>
- **任务类型**：<code | experiment | docs | scripts>

### 背景与只读上下文
- 参考文件：<列出必读路径，如 README.md / WORK.md / spec / plan>
- 相关记忆关键词：<如需查账本，填 `python3 .memory/mem.py search "..."` 关键词>

### 允许与禁止范围
- **允许修改**：<明确目录或文件清单>
- **禁止修改**：<例如：父仓其他项目、冻结实验原始数据、第三方子模块、investment-team/private/>

### 执行要求
1. <具体步骤或功能点>
2. 按 TDD 补齐或更新测试，先复现/失败再实现。
3. 不编造未验证的数据；遇到阻塞直接停止并说明卡点。

### 验收命令与交付物
- 验证命令：`<例如：.venv/bin/pytest 或 ./mvnw test>`
- 预期产出：<代码/文档/测试报告路径>
- 记忆回写：<是否需要按 `【项目/模块】...` 写入 `.memory/ledger.jsonl` 并走 `./scripts/mem-commit.sh`>
```

## 2. 独立审阅单（Codex Review Brief）

```markdown
## [Review] <任务ID> <审阅对象名称>

- **项目组**：<G1–G6> / <project_id>
- **审阅范围**：<commit SHA / diff 范围 / 文件路径 / 研究包路径>
- **角色约束**：只读审阅，不直接修改代码或覆盖原始实验记录。

### 重点核查维度
1. **正确性与边界**：逻辑漏洞、异常处理、状态恢复、数据/总账一致性。
2. **验证充分性**：测试是否真正覆盖关键失败路径，是否存在跳过或伪通过。
3. **实验与口径严谨性**（研究类适用）：是否泄露答案/后续修复、是否混淆论文数字与本地实测、统计口径是否一致。
4. **工程与安全红线**：是否误带密钥/本地路径/`private/` 数据，是否越界改动只读子模块或无关文件。

### 输出格式
按严重级别分组列出问题，每条包含 `位置（文件:行号）`、`现象与风险`、`最小修复建议`：
- **Blocker**（阻塞合并/发布）
- **Major**（重要缺陷，建议本次修复）
- **Minor**（细节改进）
- **Suggestion**（非阻塞优化建议）

最后给出一句明确结论：`Approve` / `Approve with Minor` / `Changes Requested`。
```

## 3. 跨 Agent 交接与接管单（Agent Handoff / Takeover Brief）

用于 Codex、AGY 与 Gemini 之间中途交接或无缝接管同一项任务，落盘至 `docs/codex-dispatch/handoffs/YYYYMMDD-<task_id>.md`，并在 `docs/codex-dispatch/handoffs/INDEX.md` 登记。

```markdown
## [Handoff] <任务ID> <一句话目标>

- **流向**：<codex | agy | gemini> -> <gemini | codex | agy>
- **项目组**：<G1–G6> / <project_id>
- **工作目录与分支**：<项目路径> / `<branch>`（如有 worktree 请写明路径）
- **当前状态**：<in_progress | blocked | ready_for_review | ready_for_handoff>

### 已完成进展
- <已完成的代码/文档/实验步骤>
- 已修改文件：<列出关键路径或 commit SHA>
- 已跑验证：<命令与结果，未跑请明确写“未运行”>

### 当前卡点或未完成项
1. <未完成步骤或待决策问题>
2. <已知风险或不要重复踩的坑>

### 接管后下一步
1. <接管方上手后的第一件事>
2. <验收标准与收尾要求（如回写 `.memory/ledger.jsonl`）>
```
