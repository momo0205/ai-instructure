# Agent 学会了昨天的规矩，今天还会查账吗？

IronMao 选题笔记 · 2026 年 12 月 12 日至 19 日 · 对照站点源码 `bae8cfad` 和[上一轮选题](../ai-concepts-2026-12/README.md)。论文按 arXiv 首次提交日，项目按发布或提交时间。文中模型结果来自预印本。两段本地验证都没有调用模型。

**我会把下一篇给 [RSI](https://notes.ironmao.com/topics/rsi)。** 旧文从“把耗时减少 20% 写成准确率提高 20%”讲到如何比较两个改进助手。[三版实验](https://notes.ironmao.com/topics/rsi/knowledge-self)又拆开了流程和模型的贡献。现在可以追问，助手学会了正确的做法之后，谁负责发现它已经过时？

## 1　有一笔 6 元的运费，藏进了商品销售额

打开模拟商店的订单 `O100288`。原来 `amount_minor` 是 101057 分。现在同一笔订单、同一个字段，变成了 101657 分。差出来的 600 分是运费。新接口把纯商品金额单独放在 `merchandise_minor` 里。旧脚本每次都能读到数字，做两遍加法也一定能对上。

我在 [RSI-Drift 的电商模拟器](https://github.com/SAIL-Research-Lab/RSI-Drift/blob/46c4684f57ae7d56e4b05a59c0dd28b4e389d769/rsidrift/scenes/ecommerce/platform.py#L490-L512)上切换 `S13=gross`，保留同一批订单。按北京时间、已结算、排除测试订单、全渠道统计。下面是本地计算，金额单位为元，随机种子为 0。

| 模拟月份 | 笔数 | 原商品金额 | 改版后沿用旧字段 | 多算 | 按新字段重算 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 4 月 | 78 | 76,361.64 | 76,823.64 | 462 | 76,361.64 |
| 5 月 | 75 | 78,444.92 | 78,948.92 | 504 | 78,444.92 |
| 6 月 | 78 | 80,009.64 | 80,549.64 | 540 | 80,009.64 |

换成种子 1 和 2，另六份月报同样多算，九份差额全部等于各自运费总和。这是我控制数据和取数规则做的检查。要回答“AI 能否自行发现”，得看有助手参与的对照。

### 允许助手修改自己的检查方法，值不值？

[RSI-Drift，12 月 14 日，表 4、表 10、附录 C](https://arxiv.org/html/2612.21771v1)有个很好的设计。前三轮让助手积累经验。复制当时的工作区，从第四轮起，一边照旧，另一边悄悄改规则。交给它们相同的工单，验收程序直接读最后的业务状态。作者构建了三个模拟平台，105 个一阶任务，选其中 60 个再做允许改进流程的版本。论文里的 165 不代表 165 种独立变化。

取表 10 配对的 60 项。箭头左边只允许更新技能和笔记，右边还允许改写“每轮结束时怎样复盘”的指令。数字是第 4 至 6 轮工单正确率。

| 模型 | 规则悄悄变了 | 规则照旧 | 变动环境里，错了还报完成的比例 |
| --- | ---: | ---: | ---: |
| GPT-5.6 | 37.4% → 73.6% | 100% → 85.9% | 98.0% → 58.1% |
| DeepSeek-V4.1-Flash | 62.6% → 77.9% | 100% → 93.9% | 95.1% → 88.9% |
| GLM-5 | 33.1% → 58.3% | 71.8% → 97.5% | 97.2% → 100% |
| Claude Sonnet 5 | 50.3% → 52.8% | 91.4% → 74.8% | 81.5% → 94.8% |

最后一列只看做错的工单。GLM-5 做错的比例变小了，剩下的错误却全部报了完成。GPT-5.6 在变化环境里多对了 36.2 个百分点，稳定环境里少对了 14.1 个百分点。把两种环境分别报告，才看得出把检查改得更谨慎要付什么代价。表中只节选四款，原文共八款。

**可以让读者先做一次决定。** 第一屏只给月报，问“再算一次、核对订单明细、查看当前字段说明，你先做哪一件？”第二屏把同一笔订单放在两版接口下，点开运费。第三屏让读者选一条可带到下个月的规则，再换成“接口没变”和“金额单位改变”两道题。这样读者能区分修好一份报表、学会检查字段和学会修改检查方式。

**下一轮本站实验。** 固定模型、工单顺序、工具、总 token 及调用上限。比较固定规则、只写技能、还可改复盘指令三组。让新旧复盘指令各自从同一个工作区重新开始。验收端保留标准答案，另留从未参与选版的变化类型。逐单记录读过的文档版本、调用、报表、完成声明和成本。统计变化后正确率、稳定场景误报、错报完成、首次察觉要几轮。先记录动作，再判断哪条经验真的起了作用。

### 复查本地数字

在 [RSI-Drift](https://github.com/SAIL-Research-Lab/RSI-Drift/tree/46c4684f57ae7d56e4b05a59c0dd28b4e389d769) 该提交的根目录运行。脚本固定订单集合，用模拟器的字段渲染函数隔离语义变化。作者的标准任务会另外经过接口、分页和写表。

```python
from rsidrift.scenes.ecommerce import platform as shop

for seed in range(3):
    state = shop.init_state()
    stable = shop.Kestrel(seed, {}, "2026-07-01", state)
    changed = shop.Kestrel(seed, {"S13": "gross"}, "2026-07-01", state)
    for month in ["2026-04", "2026-05", "2026-06"]:
        orders = [
            order for order in shop.gen_data(seed)
            if shop.bj_month(order["created"]) == month
            and shop.true_status(state, order) == "settled" and shop.counts(order)
        ]
        before = [stable._render(order) for order in orders]
        after = [changed._render(order) for order in orders]
        expected = round(shop.truth_revenue(seed, state, month, "ALL") * 100)
        assert sum(row["amount_minor"] for row in before) == expected
        assert sum(row["merchandise_minor"] for row in after) == expected
        gross = sum(row["amount_minor"] for row in after)
        assert gross - expected == sum(row["shipping_minor"] for row in after) > 0
        print(seed, month, len(orders), expected / 100, gross / 100, (gross - expected) / 100)
```

另跑作者的脚本对照，需安装仓库依赖。

```sh
python -m rsidrift.core.validate --scene ecommerce --seeds 0,1,2 --switches S13=gross,S13=gross_notice --tasks T01 --out /tmp/ironmao-s13.json
```

`T01` 第四轮的第一张单据对应上表的 6 月。种子 0 下，旧脚本写出 80,549.64，标准答案 80,009.64。两个开关各三个种子的逐单记录均与仓库 `validation.json` 一致。带提示的版本提供了警告，旧脚本仍然照旧算。作者的电商整套测试在本机未完全通过，Python 3.11 下逐项比对种子 0 的 184 个组合，差异仅涉及 6 个 `tickets.error` 字段，未见分数差异。

## 2　写了几百次经验，下次干活时用上了吗？

[Recurva，12 月 17 日，第 5.3、5.4 节](https://arxiv.org/html/2612.29132v1)可以接在旧文“上一轮留下了什么”后面。Harvey LAB 的 300 次提案中，改进助手写出了 297 份新工作流程。经验库非空的 252 次执行里，日志能确认的旧经验读取为 0。这两个数字的分母不同。记录里没有可确认的读取，不能据此排除其他途径的影响。

换到 WorkBuddy 办公任务，作者只改了一条规则。原来每次都留下经验，现在要求在另备的验证题上得分超过起点才留。20 条留下 11 条，最终测试平均奖励从 0.675 到 0.684，差值的 95% 区间为 −0.042 到 +0.061。11 条中有 7 条的提升还在估算的一个标准差以内。每种配置只跑一条改进序列。能确定的是留下的经验少了，最终收益仍不清楚。

### 跑过一次两层循环

我跑了[官方示例](https://github.com/LARK-AI-Lab/Recurva/blob/77a61dc2245e8746e863a27a8cdf810143cd29c8/recipes/meta_optimization/recipe.py)。内层用三步找分类分界线，外层尝试不同的起始步长和缩小步幅的比例。外层搜索看四项练习任务 X，保留规则看另外两项任务 Y。每项内层任务又分练习和留出样本。

| 外层第一轮 | 初始步长 | 缩小比例 | X | Y |
| --- | ---: | ---: | ---: | ---: |
| g1 | 5 | 0.3 | 0.895 | 0.90 |
| g2 | 5 | 0.8 | 0.945 | 0.94 |
| g3 | 20 | 0.3 | 0.990 | 0.97 |
| g4 | 20 | 0.8 | 0.965 | 0.99 |

先遮住 Y，你会选 g3。掀开 Y，第一轮领先的是 g4。跑完三轮、八个候选，程序留下第二轮的 `s2:shrink`，步长 14、比例 0.3，X 为 0.96，Y 为 1.00。第三轮另一个候选 Y 也为 1.00。**Y 已参与选版。** 想证明这套搜索办法能推广，还得加一批谁也没拿来选版的任务。这个小例子只演示搜索和保留机制。

```sh
git clone https://github.com/LARK-AI-Lab/Recurva.git
cd Recurva
git checkout 77a61dc2245e8746e863a27a8cdf810143cd29c8
uv run --no-project --python 3.13 --with rfc8785==0.1.4 python -m recipes.meta_optimization.recipe --out runs/weekly-meta
```

## 3　再补两处 RSI，分别追训练和验收

- **训练数据从哪儿来？** [EvoSynth，12 月 17 日，图 4b](https://arxiv.org/html/2612.29131v1)把失败按能力归类，针对反复出错的地方细分技能，再把新增训练样本分配给这些弱点。看同一轮、同为 25% 增量的对照。无诊断采样与完整方法在 MCP-Atlas 的 Pass@75 分别为 34.68% 和 40.88%，没见过的 Claw-Eval 平均分为 50.24% 和 51.36%。指标不同，分开读。适合补在 Knowledge Self 的 48 条样本后面。下一步试“平均补题”和“照错因补题”，同时检查老题退步和新工具迁移。
- **打分程序自己会不会错？** [RSI-Audit，12 月 14 日，表 1、3](https://arxiv.org/html/2612.22670v1)让助手找出误杀合格实现的全部测试。40 个环境里 6 个没有问题，永远交空列表也能对 15%。最高 Pass@1 为 57.5%，这组每个环境仅一次。与 [RCI](https://notes.ironmao.com/topics/rci) 关键词校验丢掉 `not` 的例子对读，一个误杀，一个放过。让读者为同一需求写两份合格实现和一份明确错误实现，先验收测试本身。

## 4　哪些旧文有了值得补的证据？

| 去处 | 新材料 | 可以给读者看的东西 |
| --- | --- | --- |
| [Magpie](https://notes.ironmao.com/topics/magpie) | [12 月 19 日，#10633 对应提交](https://github.com/yetone/magpie/commit/7f2831cdbca948a012f4a80f91d25e843fcc0639) | 测试模拟了 `agy-tui` 一种不带 `quota` 的新提示。旧网关会把 Gemini 的限流扩大到整个账号。沿 `failure → restAfter → restID` 走一次，配 `TestAgyPluginBareRateLimitRestsTheModel`。切换带插件标识与普通密钥返回的错误，后者仍应暂停整把密钥。前一版已有按模型隔离，本次补的是识别条件。提交时插件改动尚未合入，作者未做真账号实测。 |
| [DeepSeek Harness](https://notes.ironmao.com/topics/deepseek-harness) 与 [Super-agent](https://notes.ironmao.com/topics/superagent) | [12 月 16 日，0.3.0-rc.3](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.3) 和 [12 月 13 日，vHarness](https://arxiv.org/abs/2612.20556) | Windows 上取消电脑操作时，谁释放已按下的按键和鼠标？把按下、取消、清理和迟到的工具结果画成时序图。候选版修复和研究里的异步安全设计分开讲，不能说项目接入了论文方案。 |
| Harness 上下文 | [12 月 17 日，Self-Induced Livelock，第 5.4 节](https://arxiv.org/html/2612.29384v1) | 读 C 挤掉 A，重读 A 又挤掉 B。围绕工作集调整压缩触发点，pi + GPT-5-mini 在低侧 11/40 循环，高侧 0/40。做一个三文件滑块演示。论文的特定配置不能当作 DSH 的故障率。 |
| RCI 与 Jev | [12 月 16 日，ReValue，图 4](https://arxiv.org/html/2612.26870v1) | 同一批 15 份答案，先看少数派能救回多少题，再看多数派本来对却被推翻多少题。HLE 多数错且至少两份答对的 306 题，讨论和市场机制各救回 47.1%、53.9%。多数答对的 451 题，团队误推翻率各为 17.1%、14.0%。摘要的 15.4%、6.4% 讲的是单个成员。该研究测答案聚合，没有跨代训练。 |
| Evidence Lab 与记忆 | [12 月 17 日，Losing Track of Sources，第 4 节](https://arxiv.org/html/2612.28144v1) | A 和 B 都说“周三上线”，只有 A 说“上午十点”。撤销 A 后应该只保留周三。论文一组 Mem0 筛查里有 5/38 次丢失仍受支持的标识。这个结果受写入顺序与合并方式影响。让读者比较按记录删除和按单条事实更新来源集合。 |

## 5　给概念实验室留什么？

**第一位给 Skills 验收。** [12 月 16 日，When Skill Libraries Help Coding Agents](https://arxiv.org/html/2612.26833v1)覆盖 Superpowers、Matt Pocock 和 Addy Osmani 的技能库。54 组配置中，9 组的解题率有统计显著提升。用三个能被日志回答的问题查原因。模型收到正确的 Skill 了吗？照做了吗？做的检查覆盖用户要求了吗？

最有意思的是第三问。在 283 道 SWE-bench Pro 题上，SP-Fix 要求动手前列出验收项，测试时逐项核对。相比原 Superpowers，救回 60 题，改坏 28 题，净增 32/283，约 11.3 个百分点。代价是每题工具调用次数的中位数从 65 增至 124。另一组比较以不加载技能为起点，救回 52 题，改坏 26 题，净增 26/283，约 9.2 个百分点。把两个对照混在一起，会讲错故事。适合拿本站“首次播放、从文章返回、第一帧不能闪”做练习，三项要求分别点亮，展示具体漏验了哪项。

**可以长成独立专题的是 Agent 记忆。** 让同一条经验依次经历写入、被读取、影响判断、来源撤销。用 Recurva 的读取记录开场，再接 [VAM，12 月 17 日，表 1](https://arxiv.org/html/2612.29081v1) 的记忆排序，最后接来源撤销。VAM 对照历史里有无这条记忆时的任务得分，容易题更常读到某条记忆也会把它排在前面。本站要补一个随机隐藏记忆的对照，才有机会判断实际贡献。

**暂存的两条线。** [前缀缓存抖动，12 月 17 日](https://arxiv.org/html/2612.29390v1)适合以后与推理服务调度一起讲，重点看工具等待期间仍占用缓存的会话。[CoWM，12 月 17 日](https://arxiv.org/html/2612.28519v1)可以接[世界模型备稿](../ai-concepts-2026-12/world-models.md)，让读者比较同时试更多动作与细改一个动作。两项都值得做模拟器，暂时不单独开栏目。

**建议顺序**　先把差额 462 元做成 RSI 的下一篇，再让读者用 Recurva 的八个候选练习选版。工程线优先补 Magpie 的一条真实修复和 Harness 的三文件循环。等记忆撤销、经验读取和效果对照能串成同一个可复跑案例，再开记忆专题。
