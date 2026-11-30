# NovelOS Pro 1.14.0 · 长篇连载与剧本方案

独立于 NovelOS 标准版的 FeelFish 方案。全部模型走 FeelFish 积分。Carbon 一章一稿，Sonnet 做常规审读和局修，Opus 按需辅助，Sol 负责导演与连续性审计，Astra 只复核卷级冲突。作者本地批准正式设定。

## 导入 FeelFish

1. 从仓库根目录运行 `node scripts/build-novelos-pro.mjs <新目录>`，导入生成的 `feelfish.json`。选择自定义方案，确认总导演和九个岗位。
2. 在模型菜单核对 Carbon、Hydrogen、Opus 5.5、Sonnet 5.5、Sol 和 Astra。若未显示 Sonnet 或 Hydrogen，在模型配置的内置 `feelfish` 目录核对 `feelfish/claude-sonnet-5-5`、`feelfish/gemini-4-hydrogen`。全部岗位共用 FeelFish Cloud，无需第三方接口或密钥。
3. 确定性检查在本机运行。Node.js 22 可直接调用包内的 11 个 Pro 工具；支持工具直调的宿主也可按 `mcp-config.template.json` 接入同一个 stdio 服务。用 `NOVELOS_PRO_VAULT` 指向项目外已有的私有 Canon 目录。

FeelFish 导入文件给出目标模型和默认思考档。安装后需用脱敏回执核对实际模型、档位和输出预算。用 FeelFish 的执行过程核对子智能体调用；本机 MCP 回执单独保存在私有工作区。客户端只显示开关时，保留思考档待核验。

官方文档见 [FeelFish 自定义方案](https://www.feelfish.com/zh/docs/custom-agent-solution)、[自定义模型](https://www.feelfish.com/zh/docs/custom-model)、[Gemini 4 Carbon](https://aistudio.google.com/docs/models/gemini-4-carbon) 和 [OpenAI API 更新记录](https://developers.openai.com/api/docs/changelog)。

## 本机运行入口

用 `node NovelOS/tools/pro/run.mjs` 接续章前准备、逐字原稿、再点段和独立审查看稿。收到工具的暂停结果时，只提交对应作者或模型判断。工具返回审查通过的候选后，由作者在原有 Canon 入口选稿并确认批准。见 [运行命令和输入字段](templates/local-run.md)。

## 本机直接检查

在生成的包根目录运行命令。把 `NOVELOS_PRO_VAULT` 指向已有私有 Canon 目录，本地演练可使用一个空目录。

```powershell
$env:NOVELOS_PRO_VAULT = 'D:/NovelOS/private-canon'
node NovelOS/tools/pro/mcp.mjs list
node NovelOS/tools/pro/mcp.mjs call novelos_pro_plan_chapter chapter-plan.example.json
node NovelOS/tools/pro/mcp.mjs call novelos_pro_prepare_chapter chapter-handoff.example.json
```

`call` 接收参数 JSON 文件，也可用 `-` 从标准输入读取 JSON 对象，标准输出是工具原始 JSON 结果。供自动化使用时，进程退出码表示工具是否成功执行，后续流转还要看 `decision`，例如 `STALE_BASELINE` 或 `MISSING_EVIDENCE` 都要停。

取证、章包编译、交稿检查、锁段和差异只执行本机工具，按需把结果交给对应岗位。人物选择、独立审读、判断修订是否改变剧情等仍由人或模型处理。仅使用 FeelFish 对话时，缺工具结果会提示 `DIRECT_CHECK_REQUIRED`。先由本机运行对应命令，再把当次结果交回当前流程。实际回执和待查材料留在本机私有目录。

## 字数与 MCP

FeelFish 的「章节内容总字数」用于查看当前项目进度。日常写作直接使用这个显示。MCP 保留原有 11 个工作流工具，确定性检查直接在本机执行。

作者给章前 `prepare` 添 `lengthTarget` 才启动稿长复核。该目标进入章包交接哈希，按当前候选正文重新核对终稿和返工稿。计量可用 `han`（正文汉字）或 `visible`（正文非空白字符，含标点与英文），均排除章名和协议终止标记。区间越界随终审显示，由作者确认。查看 [长度目标示例](templates/local-run.md#可选的章长复核)。

## 九个岗位

| 岗位 | 模型 | 默认思考目标 | 建议输出预算 |
|---|---|---|---:|
| 总导演 | GPT-6.2 Sol | Medium，卷级用 High | 4,096 |
| 正文主笔 | Gemini 4 Carbon | Medium | 12,288 |
| 创作辅助 | Claude Opus 5.5 | Medium | 4,096 |
| 场景架构 | Claude Sonnet 5.5 | Medium | 4,096 |
| 独立读者 | Claude Sonnet 5.5 | Medium | 4,096 |
| 局部编辑 | Claude Sonnet 5.5 | Low | 4,096 |
| 连续性审计 | GPT-6.2 Sol | Medium，卷级硬冲突用 High | 4,096 |
| 卷级复核 | GPT-6.2 Astra | High | 6,144 |
| 书稿与状态管理员 | Gemini 4 Hydrogen | Low | 3,072 |

默认省略温度和其他采样参数。预算与思考档是运行目标，不同模式以路由表和实际上游回执为准。

## 模型参数与技能分配

| 模型 | 厂商规则 | 本方案使用方式 |
|---|---|---|
| Gemini 4 Carbon、Gemini 4 Hydrogen | 使用思考等级 | Carbon Medium，Hydrogen Low |
| Claude Opus 5.5、Claude Sonnet 5.5 | 常规调用使用自适应思考和 effort，省略 temperature、top_p、top_k | Opus Medium，Sonnet 架构和独立读者 Medium、局修 Low |
| GPT-6.2 Sol、GPT-6.2 Astra | 省略 temperature、top_p；OpenAI 原生工具调用使用 Responses API | Sol 日常 Medium、难章 High，Astra High |

FeelFish 通用控件不能证明某个模型支持调温或上游收到了指定思考档。方案导入文件统一省略温度。生成配置中的思考档是目标，不能取得真实回执时保持待核验。

9 个技能都在岗位上有明确调用点。总导演使用调度和卷规划，Astra 使用卷规划和连续性，其余岗位各一项。Carbon、Opus、Sonnet 读者和编辑无需文件读取权限，其唯一技能由打包脚本内嵌。正文主笔直接使用内嵌技能；为这些无文件读取权限的岗位使用 `/` 插入动态技能时，宿主可能拦截读文件。长程规则参考 [FeelFish 技能指南](https://www.feelfish.com/zh/docs/build-skills-for-novel)，会话深度参考 [Google 思考档位](https://aistudio.google.com/docs/thinking)、[Anthropic Opus](https://platform.claude.com/docs/en/models/opus-5-5/migration-guide)、[Anthropic Sonnet](https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide) 和 [OpenAI GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model)。

## 从卷纲到下一章

网文、竖屏短剧、长剧和漫剧可共用故事线，按各自媒体条件调度和验收。小说继续用批准章包及正式设定流程，剧本走分集、场次或分镜检查。交付可用本地 MCP 或 CLI 预检，正式终审使用真实读者反馈、桌读或分镜复核。参见 [作品立项与交付验收](templates/work-readiness.md)。

卷前立项可按平台、读者、作品阶段、日期和样本筛分进门及追读证据。群像章节可把二至五位关键人物的筹码、知情范围、行动和后果写进已核准章包。普通章沿用短章包，沿用既有岗位与 Skills。参见 [立项判断](templates/work-readiness.md) 和 [群像交接](templates/longform-handoff.md)。

作者可以在同一写作运行的任一已存改稿上再点段，保留各轮前后差异、失败稿和复审。整场或跨章问题先返到对应岗位。终审选择以候选哈希和当前选择凭据为准。参见 [作者点段返工](templates/author-rework.md)。

- FAST 复用批准卷卡，按需取证，Carbon 单稿，Sol 审计。前三章和抽检章加 Sonnet 盲读。
- STANDARD 在关系转折、换视角、时间跳跃或伏笔兑现时加场景架构和独立盲读。只有创作难点而无场景结构风险时，Opus 出备选，跳过架构。
- DEEP 在卷末、跨章重排或 Sol 无法解决的跨章硬冲突时交 Astra 独立复核。导演处理未决问题再交主笔。普通盲读和点段返工由 Sonnet 完成。

MCP 只读取授权 vault 里最新批准的快照，按事实键返回值、来源章节、原文引句和稿件哈希。缺事实或基准版本漂移时停止写手交接。跨章风险由导演从卷纲中提取，调度工具负责按规则分流。同一基准、同一输入的工具结果可直接复用。涉及模型判断的实际分派及积分结算由 FeelFish 执行。

已批准的承诺和伏笔可登记故事线与预计兑现章。工具提示活跃线和到期事项，到期触发关键章路径。修改已批准旧章前，先预览需重审的直接依赖、未登记依赖和后续基准。影响预览保留已批准记录，实际改稿和重新审批由作者决定。

导演处理到期伏笔后，由 MCP 直接从快照编译开写章包。实际捕获的回执通过本地 CLI 登记，与章包及原稿核对。编辑后重验最终稿，提交有逐字依据的连续性报告，关键章加独立读感。作者用本地 review 查看原稿、差异、状态提案、报告和待裁决意见。详细操作见 [长篇交接](templates/longform-handoff.md) 和 [回执与正式状态](templates/acceptance-and-runtime.md)。

本版验收覆盖离线打包、逐岗配置、只读取证、跨章调度和批准流程，还有 24 章卷线及下一卷候选的合成夹具回归。账户可用性、FeelFish 实际调度、真实整卷质量和上游参数待实测。
