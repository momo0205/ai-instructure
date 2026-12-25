# AI Infra 行业导读与实操

如果你负责一个聊天模型让用户用起来，你会遇到一连串问题。训练要从哪里读数据？作业中途掉了一张卡，能从哪里接着跑？模型上线后，用户为什么等两秒才看到第一个字？流量涨十倍时，怎样在延迟目标内用现有的卡多接请求？**AI Infra 的工作，是把这些问题变成可以重复运行、度量和修复的工程系统。** 模型团队负责能力目标和训练配方，Infra 工程师和他们一起确定系统怎样承载模型，以及性能变更后怎样验证输出质量。[OpenAI 训练性能岗位](https://openai.com/careers/training-performance-engineer-san-francisco/) · [OpenAI 多云推理服务岗位](https://openai.com/careers/software-engineer-inference-services-multicloud-san-francisco/)

这里用自回归大语言模型做主例子，因为一次训练和一次请求就能串起主要岗位。推荐、搜索排序、预测等业务也有自己的 ML 基础设施，常会把更多精力放在特征管道、定期训练、批量预测、模型更新和线上质量监测上。[Uber Michelangelo 生产机器学习平台](https://www.uber.com/us/en/blog/michelangelo-machine-learning-platform/)

## 一张图看懂工作分工

```mermaid
flowchart TD
    data["数据处理与版本"] --> train["训练作业"]
    train --> checkpoint["Checkpoint 与续训"]
    checkpoint --> release["模型产物、评测与发布"]
    release --> serving["线上服务副本"]
    user["应用发来请求"] --> gateway["网关与流量路由"]
    gateway --> serving
    serving --> engine["推理引擎 · 排队、组批、管理 KV Cache"]
    train --> compute["计算运行时 · 算子与多卡通信"]
    engine --> compute
    fleet["算力平台 · 分配 GPU、网络与存储"] -.-> train
    fleet -.-> serving
    compute --> gpu["GPU 或其他加速器执行"]
```

| 方向 | 平时会接到什么需求 | 交付物和验收 |
| --- | --- | --- |
| **算子、编译器与运行时** | 接入新模型的一种注意力结构，或给某类张量形状减少显存读写。写 CUDA、Triton 或编译优化，分析时间线，查新形状触发回退或重复编译的原因。 | GPU kernel 或编译规则、形状与精度覆盖、微基准、整模型性能及正确性结果。[Triton 算子教程](https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html) · [PyTorch 编译器动态形状](https://docs.pytorch.org/docs/stable/user_guide/torch_compiler/torch.compiler_dynamic_shapes.html) |
| **分布式训练与训练运行时** | 把训练从单机扩到多机，查同步等待、显存不足和数据读取慢，改并行方式或恢复流程。 | 可复跑基准、并行配置、训练框架改动和恢复演练。看每秒训练 token、峰值显存、恢复耗时和训练质量。[OpenAI 训练性能岗位](https://openai.com/careers/training-performance-engineer-san-francisco/) · [PyTorch DDP 教程](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) |
| **推理引擎** | 接入模型结构，改每轮组批和显存管理，比较量化、长上下文和并发下的表现。 | 引擎功能、调度算法、压测和质量回归结果。看首 token 延迟、生成速度、满足延迟目标的吞吐量。[百度基座推理岗位](https://talent.baidu.com/jobs/detail/GRADUATE/d34cbaff-ddab-41ba-b043-5f8529fec40e) · [vLLM 指标](https://docs.vllm.ai/en/latest/design/metrics/) |
| **线上推理服务** | 给上线模型分流、扩容和预热。排查高峰期间请求排队、模型副本重启或版本发布引入的延迟回归。 | 路由和限流策略、灰度发布、容量计划、看板和回滚能力。看端到端尾延迟、错误率、可用性和单位服务成本。[OpenAI 多云推理服务岗位](https://openai.com/careers/software-engineer-inference-services-multicloud-san-francisco/) · [Google SRE 灰度发布](https://sre.google/workbook/canarying-releases/) |
| **GPU 集群与算力平台** | 作业要 64 张卡，集群总数够但合适的卡型和网络位置不够。或者某台机器让整组训练变慢。 | GPU 调度策略、资源配额、节点健康检查、网络与存储管理。看作业启动等待、设备可用率和吞吐。[Kueue 工作负载准入](https://kueue.sigs.k8s.io/docs/concepts/admission/) · [OpenAI 算力平台岗位](https://openai.com/careers/software-engineer-compute-infrastructure-san-francisco/) |
| **数据与 ML 平台** | 让数据、训练、评测和部署可以复现。给多个算法团队提供自助实验、模型登记和发布流程，治理训练和线上特征的口径。 | 数据版本与加载接口、流水线、评测作业、模型注册和追踪。看数据新鲜度、实验复现率、发布耗时和质量指标。[OpenAI 训练数据基础设施岗位](https://openai.com/careers/software-engineer-data-infrastructure-research-san-francisco/) · [Uber Michelangelo 平台演进](https://www.uber.com/us/en/blog/from-predictive-to-generative-ai/) |

同样叫「调度」，也在回答三个尺度的问题。**集群**决定一组训练进程或服务副本放到哪些机器，**网关**决定一个请求进哪个服务副本，**引擎**决定这一轮 GPU 计算带上哪些正在等待或生成的请求。排队都能表现为慢，三层需要分别打点。[Kueue 准入](https://kueue.sigs.k8s.io/docs/concepts/admission/) · [OpenAI 多云推理服务岗位](https://openai.com/careers/software-engineer-inference-services-multicloud-san-francisco/) · [Orca 迭代级调度](https://www.usenix.org/conference/osdi22/presentation/yu)

### 从招聘描述判断真实的工作范围

- **看团队直接服务谁。** 训练运行时服务研究和算法团队，推理服务团队服务产品与 API 调用方，云算力团队服务有资源配额和大规模作业的租户。Uber 的平台服务内部 ML 开发者，覆盖模型生命周期。团队的下游用户决定它把什么指标放在最前面。[OpenAI 训练性能岗位](https://openai.com/careers/training-performance-engineer-san-francisco/) · [Uber Michelangelo 平台演进](https://www.uber.com/us/en/blog/from-predictive-to-generative-ai/) · [百度异构算力平台岗位](https://talent.baidu.com/jobs/detail/SOCIAL/f261d963-45f3-4f8b-b6eb-c4e5e1d5de55)
- **看工作描述里的动词。** 「实现、融合、适配」结合 C++、CUDA 和张量形状，多指内核或引擎。「准入、配额、节点健康」结合 Go、Kubernetes 和高速网卡，多指算力平台。「分流、监控、扩缩容」结合请求指标和生产值班，多指在线服务。有些团队把其中几项放进同一个岗位。公开职位可以读成团队的职责样本。[百度基座推理岗位](https://talent.baidu.com/jobs/detail/GRADUATE/d34cbaff-ddab-41ba-b043-5f8529fec40e) · [百度异构算力平台岗位](https://talent.baidu.com/jobs/detail/SOCIAL/f261d963-45f3-4f8b-b6eb-c4e5e1d5de55) · [OpenAI 多云推理服务岗位](https://openai.com/careers/software-engineer-inference-services-multicloud-san-francisco/)

看具体团队时，可以拿「新模型从交给你到上线，你负责哪几步」「做完这次优化，哪个指标必须变化」这两个问题来对照招聘描述。能讲清上下游和验收条件，通常比记住工具名更能说明你理解了岗位。

## 推理引擎与线上服务

### 一次聊天请求怎么跑

1. **进入系统。** 网关按模型版本和副本状态路由。服务做请求解析，将文本转成 token，进入推理引擎的等待队列。
2. **Prefill 处理输入。** 模型读取 prompt 的 token，计算各层注意力用到的 K、V 中间状态并保存到 **KV Cache**，同时为生成第一个输出 token 提供结果。上下文较长时，要处理的输入位置更多。已有相同前缀的请求，在支持前缀缓存时可以复用对应的计算状态。
3. **Decode 继续生成。** 在普通自回归解码中，每轮生成下一个 token，再把它加入上下文。每一步读历史 K、V 并写入新位置的 K、V，直到结束。服务把输出增量回传给客户端。
4. **引擎决定怎样共享资源。** 连续批处理可在每轮更新一起跑的请求集合。完成的请求退出，空出位置后新请求可加入。PagedAttention 则用固定大小的块管理不同序列的 KV Cache，以减少预留空间和碎片。批次能装多少活跃请求受 token 数量、显存和延迟目标共同约束。[Orca 调度论文](https://www.usenix.org/conference/osdi22/presentation/yu) · [PagedAttention 论文](https://arxiv.org/abs/2309.06180) · [vLLM 前缀缓存](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)

**先算一笔显存账。** 假设权重有 70 亿个参数、每个用 BF16 的 2 字节，光权重就约 14 GB。再假设一个 32 层模型每层有 8 个 KV head、每个 head 有 128 个元素，K 和 V 均用 BF16。每 token 的 KV 数据量是 `2 × 32 × 8 × 128 × 2 = 131,072` 字节，即 128 KiB。8,192 个 token 就约 1 GiB。这里算的是一个完整序列的 KV 数据量，分片、量化、前缀共享、实际分配与临时缓冲区会改变单卡用量。长上下文或多并发推高显存需求，也会改变同一台机器能承载的流量。[PagedAttention 论文](https://arxiv.org/abs/2309.06180)

### 一个假设的线上工单

**「流量涨了以后，首字 p99 从 250 毫秒变成 2 秒，开始输出之后看起来还挺快。」** p99 是一个分位数，约 99% 的已测样本耗时在该值以内。先确认指标测量端点、失败和超时口径。客户端 **TTFT** 从发起请求算到收到首个 token。引擎还可以分别记录请求排队、prefill、decode 的耗时。**ITL** 衡量两次流式输出之间的时间，**TPOT** 通常是请求级的每个后续 token 平均时间。工具口径可能有差异，尤其当一个流式事件带多个 token 时。[vLLM 压测口径](https://docs.vllm.ai/en/stable/benchmarking/cli/#understanding-the-latency-metrics) · [vLLM 分阶段指标](https://docs.vllm.ai/en/latest/design/metrics/)

1. **先找到慢请求花时间的阶段。** 把同一请求的网关、排队、prefill、decode 记录对齐，按模型版本、实例、输入 token 长度分桶。阶段的 p99 各自对应可能不同的请求，沿单请求时间线才能看到它们如何叠加。
2. **排队涨，先看负载和容量。** 等待请求数、正在运行的请求数、队列长度、路由是否集中、KV 块使用率、副本是否就绪。如果问题出在部分副本，可对照健康副本并验证分流。若到达率超过可持续处理能力，用限流、扩容或改调度策略缓解，再重放同一批流量判断根因。
3. **Prefill 涨，检查输入分布。** 看近期是否接入了长文档、模板是否加长、前缀缓存命中是否变了。把长、短输入混合压测，验证是否需要分块 prefill 或调整队列的 token 预算。DistServe 论文还演示了分开部署 prefill 和 decode 的方案，此时还要计入跨实例传输 KV 的代价。
4. **Decode 慢，量化出字变慢的程度。** 看 ITL、TPOT 与系统输出 tokens/s 是否同向变化，再用 profiler 查 GPU 计算、显存带宽和多卡通信。把优化前后放在相同模型、硬件、输入输出长度、并发和到达率下对照，向上看错误率与质量。
5. **过灰度再放大。** 小比例流量对照同版本基线，量延迟分位数、失败率、模型评测和满足服务目标的请求数。达标吞吐（goodput）关注每秒完成了多少满足目标的请求。高峰时批次变大可能拉高总 tokens/s，同时让更多请求错过首 token 时限。容量评估以业务接受的延迟和质量为约束。[vLLM 生产指标](https://docs.vllm.ai/en/stable/usage/metrics/) · [Sarathi-Serve 论文](https://www.usenix.org/conference/osdi24/presentation/agrawal) · [DistServe 论文](https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin) · [Google SRE 灰度发布](https://sre.google/workbook/canarying-releases/)

处理这个工单会落到具体产物。一份可重放的输入长度分布与到达率、一条带阶段计时的 trace、一张新旧版本容量曲线，或者一份包含复现命令和回滚阈值的上线变更。当现象能稳定复现，下一次改动才能自动查出回归。

## 写算子到底是在写什么

用 `softmax` 举例。它把一行分数变成一行概率。直接拆成求最大值、减法、指数、求和、除法等操作，可能让中间张量多次来回读写 GPU 显存。融合实现对合适的输入形状把中间值留在片上存储，复用一次读入的数据，减少往返。算子工程师要从真实模型的形状和精度出发，选并行布局，用基准测耗时，在参考实现旁验证误差，并检查整模型收益。FlashAttention 采用类似的 IO 视角，用分块降低注意力计算中的显存读写。[Triton 融合 softmax 教程](https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html) · [FlashAttention 原论文](https://arxiv.org/abs/2205.14135)

**逻辑算子**描述对张量做什么，**GPU kernel** 是设备执行的程序，**编译器**可以从算子图中识别融合机会、为不同形状生成代码，**推理引擎**则决定这批请求什么时候运行、带哪些 token。一个典型任务是先用 trace 验证某个热点，再写或改 kernel，补充形状与精度覆盖，对照原实现，接回模型压测。即使某个 kernel 更快，最终性能仍取决于它占关键路径多少时间。[PyTorch 编译器 FAQ](https://docs.pytorch.org/docs/main/user_guide/torch_compiler/torch.compiler_faq.html) · [NVIDIA Nsight Compute 排查指南](https://docs.nvidia.com/nsight-compute/ComputeTriage/)

## 训练作业从启动到故障恢复

模型团队提交代码、数据位置和训练配置。训练运行时负责分布式执行和恢复训练状态，集群平台负责准入、拉起进程、资源供给和节点健康。用 PyTorch 和 Kubernetes 上的 Kueue 串起这条链。[PyTorch 分布式训练概览](https://docs.pytorch.org/tutorials/beginner/dist_overview.html) · [Kueue 概览](https://kueue.sigs.k8s.io/docs/overview/)

### 一次 step 怎么跑

这里把一次优化器更新叫一个 **step**。假设有 4 张 GPU，每张卡运行一个训练进程。进程在通信组内的编号叫 **rank**。以 DDP（DistributedDataParallel）为例，各 rank 保有一份模型副本，由训练程序分配不同的数据。忽略梯度累积时，一次 step 可以拆成三步。[PyTorch DDP API](https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html) · [DDP 内部设计](https://docs.pytorch.org/docs/stable/notes/ddp.html#internal-design)

1. **取数据并前向计算。** 每个 rank 读取自己的 batch，用本地模型做预测并计算 loss，也就是衡量预测结果的目标函数值。
2. **反向计算并同步梯度。** 各 rank 用自己的 loss 计算梯度。DDP 将梯度装进多个桶，桶就绪后发起 `all-reduce`，让各 rank 都拿到同一份归约后的梯度。较早就绪的桶可以一边通信，一边继续计算后续梯度。
3. **本地更新参数。** 反向结束时梯度同步完成。训练进程各自调用 `optimizer.step()`。如果初始状态与更新逻辑一致，各份模型会应用同样的更新。只要有一个 rank 迟迟到不了某次集体通信，依赖这次同步的其他 rank 也会等。

如果模型副本加上梯度和优化器状态挤不进一张卡，可以用 FSDP（Fully Sharded Data Parallelism）把这三类状态分片。以 PyTorch FSDP2 为例，算某组参数之前，用 `all-gather` 临时拼齐这组参数。前向后若释放完整参数，反向前就要再拼一次。反向算出的梯度经 `reduce-scatter` 聚合并分片，各 rank 用结果更新自己持有的参数分片。是否在前向后释放完整参数，以及每次拼多少参数，都会影响峰值显存和通信耗时。[PyTorch FSDP2 教程](https://docs.pytorch.org/tutorials/intermediate/FSDP_tutorial.html#how-fsdp2-works) · [FSDP2 API 与通信分组](https://docs.pytorch.org/docs/stable/distributed.fsdp.fully_shard.html)

还可以**切分计算本身**。张量并行（TP）把一层里的矩阵运算分到多卡，并在层内交换或合并结果。流水线并行（PP）把不同层放到不同阶段，让多个小批次依次流过。训练运行时会组合这些方式，决定通信频繁的进程应该放在哪一组互联更快的卡上，并对比调整前后的单步耗时与峰值显存。[Llama 3 技术报告的并行策略](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS2)

### 作业如何排队和落到机器上

假设一个团队提交了要同时使用 8 台机器、每台 8 张 GPU 的训练作业。Kueue 先决定作业何时可以启动。作业经过 `LocalQueue` 进入 `ClusterQueue` 的配额管理，检查所需卡型和资源额度。启用拓扑感知调度时，准入还会考虑目标机架等拓扑域内是否有足够的可用资源。Kubernetes 调度器再负责把各 Pod 放到具体节点。三个阶段各自有等待时间，依次是等准入、等 Pod 就绪、等训练进程集合并产出第一个 step。[Kueue 准入](https://kueue.sigs.k8s.io/docs/concepts/admission/) · [拓扑感知调度](https://kueue.sigs.k8s.io/docs/concepts/topology_aware_scheduling/) · [PyTorch `torchrun` 启动](https://docs.pytorch.org/docs/stable/elastic/run.html#deployment)

同步作业需要整组进程参与。有 64 张空闲卡，也可能凑不出满足机型和同机架约束的 8 台整机。如果只起来 7 台，已经启动的进程可能占着 GPU 等第 8 台。Kueue 的 `waitForPodsReady` 可以在超时后驱逐作业、释放配额并重新排队。平台工程师要把这类资源约束、排队优先级、就绪超时和重试行为做成团队能复用的提交模板与策略。[Kueue 全有或全无调度](https://kueue.sigs.k8s.io/docs/concepts/all_or_nothing/) · [Kueue `waitForPodsReady` 配置](https://kueue.sigs.k8s.io/docs/tasks/manage/setup_wait_for_pods_ready/)

### Checkpoint 如何接续进度

Checkpoint 是可重新加载的训练状态。要从第 1,000 个 step 继续，通常要保存模型参数、优化器状态和全局 step。按训练脚本的需要，还要保存学习率调度器、随机数和数据读取位置等状态。分片训练可以用 PyTorch Distributed Checkpoint 让多个 rank 并行读写模型和优化器状态，加载时支持重新分片。数据位置等应用状态仍需由训练程序保存和恢复。[PyTorch 分布式 Checkpoint API](https://docs.pytorch.org/docs/stable/distributed.checkpoint.html) · [PyTorch Elastic 训练脚本](https://docs.pytorch.org/docs/stable/elastic/train_script.html)

保存越勤，故障后重做的 step 越少，写入和暂存的开销也越频繁。异步保存可以将部分写盘移出训练关键路径，但会占用额外的 CPU 暂存内存。一个可验收的恢复方案会等分片写完才发布新 checkpoint，保留上一个完整版本，并演练作业被终止后能否加载、继续按预期读数据并完成下一次更新。`torchrun` 配置了重试时可以在 worker 失败后重启整组进程，恢复点由训练脚本加载。[PyTorch 异步保存教程](https://docs.pytorch.org/tutorials/recipes/distributed_async_checkpoint_recipe.html#asynchronous-checkpointing-overview) · [`torchrun` 故障模式](https://docs.pytorch.org/docs/stable/elastic/run.html#failure-modes)

### 一个多机训练卡住的假设工单

假设多数 rank 在同一个 step 报 NCCL timeout。NCCL 是 GPU 集体通信库。先用作业 ID、step 和时间戳把各 rank 日志及节点事件对齐，找最先异常的进程。某个 rank 如果在进入通信前已经因显存不足退出，其余 rank 会在通信里等待。进程都活着时，可以用 PyTorch Flight Recorder 对比通信组内各 rank 的操作序号、类型、张量形状和执行状态，查出谁没进入操作，或者各 rank 是否执行了不同的操作。[PyTorch Flight Recorder 教程](https://docs.pytorch.org/tutorials/unstable/flight_recorder_tutorial.html)

如果所有相关 rank 都进入了同一操作，但完成时间显著拉长，接着看耗时集中在哪台机器和哪条链路。把通信轨迹与 GPU 错误、PCIe 或 NVLink 流量、网卡和交换机计数器对齐，再在可疑节点和健康节点上对照跑通信基准。替换或隔离可疑节点后验证异常是否消失，从已完成的 checkpoint 重启后验证 step 能否继续推进。[NVIDIA DCGM 性能指标](https://docs.nvidia.com/datacenter/dcgm/latest/learn/modules/profiling.html) · [Meta RoCE 论文的网络可观测性](https://engineering.fb.com/wp-content/uploads/2024/08/sigcomm24-final246.pdf#page=11) · [Meta 硬件故障检测与恢复](https://engineering.fb.com/2025/07/22/data-infrastructure/how-meta-keeps-its-ai-hardware-reliable/)

### 工程师交付什么，怎么验收

| 工作 | 可交付的东西 | 看哪些指标 |
| --- | --- | --- |
| 共享集群调度 | 作业提交模板、GPU 配额和优先级策略、拓扑约束、排队看板 | 排队深度、准入等待时间分布、准入到全部 Pod 就绪的耗时、驱逐和重排次数。Kueue 的 `kueue_admission_wait_time_seconds` 从创建或重新入队计到准入。[Kueue Prometheus 指标](https://kueue.sigs.k8s.io/docs/reference/metrics/) |
| 训练性能 | 可复跑的单机和多机基准、各 rank 时间线、并行配置与变更前后对比 | step 耗时分布、训练中的全局 tokens/s、峰值显存、数据等待时间和未被计算覆盖的通信耗时。对比时记录模型、序列长度、全局 batch 和 GPU 数。[PyTorch FSDP2 预取](https://docs.pytorch.org/tutorials/intermediate/FSDP_tutorial.html#forward-backward-with-prefetching) · [Llama 3 表 4 的对照口径](https://arxiv.org/html/2407.21783v3#S3.T4) |
| 可靠性与成本 | 自动续跑逻辑、节点健康检查、故障分类、告警和排障手册、恢复演练记录 | checkpoint 写入与加载时间、从中断到首个恢复 step 的时间、回退步数、有效训练时间比例。做成本对比时，还可以把已分配的 GPU 小时除以最终保留下来的训练 token 数，让空等和重算也计入成本。[PyTorch Elastic](https://docs.pytorch.org/docs/stable/elastic/run.html#failure-modes) · [Meta 有效训练时间定义](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS4) |

### Meta 的 Llama 3 405B 预训练

**规模。** Meta 的技术报告列出了 8,192 和 16,384 张 H100 的运行配置。预训练 405B 模型时最多用到 16,384 张卡。报告给出了 **54 天预训练观测窗口**内的中断统计。[Llama 3 技术报告 §3.3.1](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS1) · [表 4](https://arxiv.org/html/2407.21783v3#S3.T4)

**中断。** 54 天内共发生 **466 次作业中断**，其中 **47 次**是固件升级、配置或数据集更新等计划内操作，**419 次**是意外中断。报告将约 78% 的意外中断归因于已确认或疑似硬件问题。软件缺陷、交换机和线缆也出现在原因列表里。[Llama 3 技术报告 §3.3.4](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS4) · [表 5](https://arxiv.org/html/2407.21783v3#S3.T5)

**诊断和恢复。** Meta 缩短作业启动与 checkpoint 写入时间，并用 PyTorch 的 NCCL Flight Recorder 保留集体通信事件和调用栈。通信超时时自动留下诊断数据，还可以对比各进程的轨迹缩小慢节点排查范围。同期的 Meta MAST 论文解释了机器故障后的平台恢复流程，集群管理器可以在替换机器上重启工作负载，训练程序再加载 checkpoint 接续执行。[Llama 3 技术报告 §3.3.4](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS4) · [Meta MAST 论文，第 5 页](https://www.usenix.org/system/files/osdi24-choudhury.pdf#page=5)

**系统成果。** Meta 报告称，观测期内 3 次需要显著人工介入，其余由自动化处理，报告给出的有效训练时间超过 **90%**。有效训练时间比例看经过的总时间中有多少在推进有用训练。表 4 的 **38%–43% BF16 MFU** 衡量不同配置下模型计算吞吐达到 GPU 理论 BF16 算力的比例。两个量适合回答不同的问题，分别是「经常停吗」和「跑起来以后算得快吗」。[Llama 3 技术报告 §3.3.4](https://arxiv.org/html/2407.21783v3#S3.SS3.SSS4) · [表 4](https://arxiv.org/html/2407.21783v3#S3.T4)

## 模型怎样上线并保持可追溯

训练产物交给发布系统时，一起登记运行要用的模型权重、tokenizer、配置、模板与评测结果，并保留训练数据和代码版本的关联。服务镜像或引擎版本也会影响执行，所以压测和灰度需要记录确切组合。平台工程师会接入自动评测、上线审批或发布策略、版本回滚和生产指标，让团队能回答「这个请求由哪版模型和哪版引擎处理」。在推荐等场景，还要让离线训练和线上预测使用语义一致的特征。Uber Michelangelo 的工程文章画出了控制面、离线工作流与在线预测之间的接口。[Uber Michelangelo 2.0 架构](https://www.uber.com/us/en/blog/from-predictive-to-generative-ai/) · [Google SRE 灰度发布](https://sre.google/workbook/canarying-releases/)

**一个推理工程师的工作日。** 上午和模型同事定好新模型要支持的上下文长度及质量门槛，跑一组基准发现输入一长就有尾延迟回归。下午把慢请求复现到测试环境，通过阶段计时定位，再调配置或改代码。提交时附上输入分布、性能和质量对照，确认服务同事拿得到灰度指标、知道何时回滚。对于负责集群的人，同一次上线可能对应评估卡量、检查实例就绪和发布期间预留容量。[OpenAI 多云推理服务岗位](https://openai.com/careers/software-engineer-inference-services-multicloud-san-francisco/) · [Google SRE 灰度发布](https://sre.google/workbook/canarying-releases/)

## 在 Mac 上拆解一次慢请求

**问题。** 在单请求、同一个模型、固定输出长度的条件下，把输入拉长，慢在哪里？

**实测环境。** 2026 年 12 月 7 日，Apple Silicon Mac，Ollama 0.40.17，已在本机缓存的 `llama3.2:latest`（3.2B，Q4_K_M）。先预热一次，随后串行交替各跑 5 次短、长输入，记录中位数。每次更换开头少量 token，减少跨请求前缀复用。模型实际生成均为 64 token。

| 场景 | API 报告的输入 token | 客户端首段正文 | 服务端 prompt 计算 | 服务端生成速度 | 客户端收到完成事件 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 短输入 | 36 | 95 ms | 67 ms | 91.5 token/s | 783 ms |
| 长输入 | 971 | 967 ms | 945 ms | 89.3 token/s | 1,686 ms |

**结论。** 这组请求的首段正文等待增加约 872 毫秒，服务端 prompt 计算量出的耗时增加约 879 毫秒，生成速度大致相近。因此首先查输入长度与 prefill。脚本测的是客户端收到首个可见正文片段的时间，作为首 token 体验的近似。服务端耗时字段和客户端时钟的边界不同，表中各列分别取中位数。每组 5 次适合做机制演示，线上 p99 和容量需要用代表性流量与更多样本另测。[Ollama 流式响应](https://docs.ollama.com/api/streaming) · [生成接口计时字段](https://docs.ollama.com/api/generate)

**复跑。** 用下方命令重新测得首段正文中位数约为 106 和 972 毫秒，生成速度约为 87 和 86 token/s。首次实验的预热请求还花了约 2.4 秒加载模型，分析真实服务时可以把模型加载单独计时。

### 复跑命令

Ollama 在本机运行并拥有相应模型时，直接执行下面的命令。也可以在另一个终端启动 `ollama serve`，并用 `ollama pull llama3.2:latest` 下载模型。脚本只向本机 `127.0.0.1` 发送合成输入。不同设备和软件版本会影响绝对耗时。[Ollama Llama 3.2 模型页](https://ollama.com/library/llama3.2) · [Ollama 参数说明](https://docs.ollama.com/modelfile#valid-parameters-and-values)

```bash
env -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY python3 - <<'PY'
import json
import statistics
import time
import urllib.request


def measure(prefix, repetitions):
    passage = "The class meets on Thursday. The group works in the library and reports the results. "
    prompt = f"{prefix}\n{passage * repetitions}\nContinue the list through 500.\n1, 2, 3,"
    payload = {
        "model": "llama3.2:latest",
        "prompt": prompt,
        "stream": True,
        "raw": True,
        "keep_alive": "1m",
        "options": {"num_ctx": 4096, "num_predict": 64, "temperature": 0},
    }
    request = urllib.request.Request(
        "http://127.0.0.1:11434/api/generate",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    start = time.perf_counter()
    first_text = None
    with urllib.request.urlopen(request, timeout=90) as response:
        for line in response:
            event = json.loads(line)
            if "error" in event:
                raise RuntimeError(event["error"])
            now = time.perf_counter()
            if first_text is None and event.get("response", "").strip():
                first_text = now
            if event.get("done"):
                if first_text is None:
                    raise RuntimeError("No visible output")
                return {
                    "input_tokens": event["prompt_eval_count"],
                    "output_tokens": event["eval_count"],
                    "first_text_ms": (first_text - start) * 1000,
                    "prefill_ms": event["prompt_eval_duration"] / 1e6,
                    "decode_tokens_s": event["eval_count"] * 1e9 / event["eval_duration"],
                    "e2e_ms": (now - start) * 1000,
                    "load_ms": event["load_duration"] / 1e6,
                }
    raise RuntimeError("Stream ended before the done event")


warmup = measure("warmup", 1)
print("warmup", {key: round(value, 2) for key, value in warmup.items()}, flush=True)
results = {"short": [], "long": []}
for trial in range(5):
    for offset, (name, repetitions) in enumerate((("short", 1), ("long", 56))):
        row = measure(str(21 + trial * 2 + offset), repetitions)
        results[name].append(row)
        print(name, trial + 1, {key: round(value, 2) for key, value in row.items()}, flush=True)
for name, rows in results.items():
    print(name, "median", {key: round(statistics.median(row[key] for row in rows), 2) for key in rows[0]}, flush=True)
PY
```

## 四周学习路线

按自己熟悉的语言动手。需要的模型基础是能解释张量、一次前向、loss、梯度更新和自回归生成。推理实验可以用当前 Mac，从本地 HTTP 请求开始。卡间通信和 CUDA 算子阶段再用配置匹配的 Linux 多 GPU 或单 GPU 环境。[Stanford CS336 课程与 Systems 作业](https://cs336.stanford.edu/) · [PyTorch DDP 教程](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html)

| 周次 | 实验 | 验收 |
| --- | --- | --- |
| **第 1 周 · 跑通一次请求** | 先跑上面的实验。再独立改变输出上限，记录实际输出 token 数、首段等待和完成时间。阅读 vLLM benchmark 的计时定义。 | 写出客户端首段、prefill、后续生成和整体耗时的区别，给出一组能复跑的证据。[vLLM Benchmark CLI](https://docs.vllm.ai/en/stable/benchmarking/cli/) |
| **第 2 周 · 做一次容量测试** | 保持模型和硬件固定，在本机用并发客户端测试 1、2、4、8 个在途请求。若有适配的 Linux GPU 环境，可换成 vLLM，控制到达率和输入长度分布，记录队列、TTFT、ITL 和总输出 tokens/s。 | 写一页容量报告，标明模型、输入分布、并发、请求样本数、超时率、分位数与观察到的拐点。给定假设延迟目标时，指出哪档负载开始达不到目标。[vLLM Benchmark CLI](https://docs.vllm.ai/en/stable/benchmarking/cli/) · [vLLM 服务指标](https://docs.vllm.ai/en/stable/usage/metrics/) |
| **第 3 周 · 做一次训练恢复** | 跑一个小 PyTorch 训练，记录 step、训练量和 loss。保存模型、优化器、step 和学习率调度器状态，主动结束这一专用练习进程，从文件恢复。再用两进程 CPU/Gloo 跑 DDP，给一个 rank 在指定 step 加短暂延时，测其他 rank 的 step 耗时。 | 恢复后 step 和学习率状态延续，能说清已保存的状态。用对齐到同一 step 的日志验证快进程为何等慢进程。实际跨卡吞吐另在多卡机器上测试。[DDP 教程](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) · [PyTorch 通信后端说明](https://docs.pytorch.org/docs/stable/distributed.html#which-backend-to-use) · [PyTorch 保存与加载教程](https://docs.pytorch.org/tutorials/beginner/saving_loading_models.html) |
| **第 4 周 · 复现一种优化** | 偏推理可比较前缀缓存开启与关闭时，相同前缀和不同前缀的 TTFT。偏训练可比较不同数据加载设置和 step 时间线。偏底层可在适配 GPU 上完成 Triton 融合 softmax，对照基线测多种形状。偏平台可做两个模型服务实例的固定比例分流，演练回滚并定义观测指标。 | 交付一份变更前后对照，包含假设、复现条件、性能变化和正确性或服务质量门槛。[vLLM 前缀缓存](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/) · [PyTorch Profiler](https://docs.pytorch.org/docs/stable/profiler.html) · [Triton 融合 softmax](https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html) · [Google SRE 灰度发布](https://sre.google/workbook/canarying-releases/) |

### 学完用这三个问题自测

1. 输入长度没变，首段等待变慢，生成节奏差不多。哪两种观测能把「排队久」和「prefill 慢」分开？
2. 四个训练进程中，一个拿到数据晚。为什么其他三个的单步耗时也会增加？要用哪些日志或时间线证明它？
3. 优化让算子快了 30%，但整模型延迟几乎不变。你会怎样测它在模型关键路径上的比例，又怎样验证线上变慢的请求是不是走到了这个实现？

带着这些问题阅读原文。推理先读 Orca 的图 4、PagedAttention 的 KV 内存管理与 DistServe 的图 1。训练先读 PyTorch DDP 的通信设计和 Llama 3 技术报告 §3.3。再深入可以做 CS336 Systems 作业的 profiling 部分，观察模型执行时间线之后再做 CUDA 或 Triton 实现。[Orca 图 4](https://www.usenix.org/system/files/osdi22-yu.pdf#page=6) · [PagedAttention 论文](https://arxiv.org/abs/2309.06180) · [DistServe 图 1](https://www.usenix.org/system/files/osdi24-zhong-yinmin.pdf#page=2) · [DDP 内部设计](https://docs.pytorch.org/docs/stable/notes/ddp.html#internal-design) · [Llama 3 技术报告 §3.3](https://arxiv.org/html/2407.21783v3#S3.SS3) · [CS336 Systems 作业](https://cs336.stanford.edu/#coursework)
