# NovelOS Pro 1.18.1 · 长篇连载与剧本方案

每个项目只有一个正文岗位和一个副写岗位。默认 Carbon 主写、Opus 5.5 副写，`--writer=opus` 交换两岗位的模型。Sonnet 总导演根据同一份批准材料分派，主笔交正文，副写解决卡点。全部模型走 FeelFish 积分，作者在本机批准正式设定。

第一次使用可以把仓库或解压后的安装包交给桌面 Agent，请它按 [安装与首次检查](AGENTS.md) 操作。

构建协作版使用 `node scripts/build-novelos-pro.mjs <新目录> --market`。协作版用 FeelFish 内置工具派写和保存候选稿，作者可以直接要求写本章或本集。[协作版 ZIP 与校验值](https://github.com/maximum-creator/The-heart-of-the-creator/releases/tag/novelos-pro-market-v1.18.1) · [市场版使用说明](https://github.com/maximum-creator/The-heart-of-the-creator/blob/main/pro/market/README.md)

## 导入 FeelFish

1. 从仓库根目录运行 `node scripts/build-novelos-pro.mjs <新目录>`。要将这个项目的正文模型固定为 Opus，在目录后加 `--writer=opus`。导入生成的项目文件夹。
2. 选择自定义方案，核对「总导演」为主智能体、「正文主笔」只有一个，且显示模型与 `doctor` 的 `writerModel` 一致。全部岗位用 FeelFish Cloud。
3. 确定性检查在本机运行。Node.js 22 可直接调用包内的 11 个 Pro 工具；支持工具直调的宿主也可按 `mcp-config.template.json` 接入同一个 stdio 服务。用 `NOVELOS_PRO_VAULT` 指向项目外已有的私有 Canon 目录。

FeelFish 导入文件给出目标模型和默认思考档。安装后需用脱敏回执核对实际模型、档位和输出预算。用 FeelFish 的执行过程核对子智能体调用；本机 MCP 回执单独保存在私有工作区。客户端只显示开关时，保留思考档待核验。

官方文档见 [FeelFish 自定义方案](https://www.feelfish.com/zh/docs/custom-agent-solution)、[积分消耗说明](https://www.feelfish.com/zh/docs/models-cost) 和 [Gemini 4 Carbon](https://aistudio.google.com/docs/models/gemini-4-carbon)。

## 本机运行入口

用 `node NovelOS/tools/pro/run.mjs` 接续章前准备、逐字原稿、再点段和独立审查看稿。收到工具的暂停结果时，只提交对应作者或模型判断。工具返回审查通过的候选后，由作者在原有 Canon 入口选稿并确认批准。见 [运行命令和输入字段](templates/local-run.md)。

## 本机直接检查

在生成的包根目录运行 `node NovelOS/tools/pro/mcp.mjs doctor`，确认包内路由和离线示例可用。执行真实章务时，把 `NOVELOS_PRO_VAULT` 指向项目外的私有 Canon 目录。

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

## 岗位与主笔选择

| 岗位 | 模型 | 默认思考目标 | 建议输出预算 |
|---|---|---|---:|
| 总导演 | Claude Sonnet 5.5 | Low，关键章 Medium | 4,096 |
| 正文主笔 | Gemini 4 Carbon 默认，构建可选 Claude Opus 5.5 | Medium | 12,288 |
| 副写 | 默认 Claude Opus 5.5，Opus 主写时由 Carbon 接手 | Low | 1,536 |
| 场景架构 | Claude Sonnet 5.5 | Medium | 4,096 |
| 独立读者 | Claude Sonnet 5.5 | Medium | 4,096 |
| 局部编辑 | Claude Sonnet 5.5 | Low | 4,096 |
| 连续性审计 | Claude Sonnet 5.5 | Low，关键章 Medium | 4,096 |
| 卷级复核 | Gemini 4 Neon | Medium，按跨章冲突触发 | 6,144 |
| 书稿与状态管理员 | Gemini 4 Neon | Low，仅对复杂状态变化触发 | 2,048 |

项目固定主笔模型。导演只调用 `dispatch.writer` 指定的 `novelos-pro-gemini`，Carbon 和 Opus 构建共用这个岗位 ID。章包交接绑定预期模型，有真实回执时核对模型，漂移会阻断审稿。更换主笔时，使用对应预设的独立项目和新 run，保留原稿。1.16.x 双岗位版本升级时单独导入新目录。旧稿可继续读取，未完成的旧 Opus 派单需重新准备。

默认省略温度和其他采样参数。FeelFish 导入配置给每个岗位设一个默认思考档。需要切换档位时使用客户端支持的设置，实际档位和预算以上游回执为准。

## 模型参数与技能分配

| 模型 | 厂商规则 | 本方案使用方式 |
|---|---|---|
| Gemini 4 Carbon、Gemini 4 Neon | 使用思考等级 | Carbon Medium，Neon 状态 Low／卷级 Medium |
| Claude Opus 5.5、Claude Sonnet 5.5 | 常规调用使用自适应思考和 effort，省略 temperature、top_p、top_k | Opus Medium，Sonnet 按岗位及风险使用 Low、Medium、High |

FeelFish 通用控件不能证明某个模型支持调温或上游收到了指定思考档。方案导入文件统一省略温度。生成配置中的思考档是目标，不能取得真实回执时保持待核验。

9 个岗位共享 9 份技能。导演使用调度和卷规划，卷级复核员使用卷规划和连续性，其余岗位各一项。主笔、副写、独立读者和编辑各有一份内嵌技能。参见 [FeelFish 技能指南](https://www.feelfish.com/zh/docs/build-skills-for-novel)、[Google 思考档位](https://aistudio.google.com/docs/thinking) 和 [Anthropic 思考档位](https://platform.claude.com/docs/en/build-with-claude/effort)。

| 具名权限岗位 | MCP 工具 | 使用时机 |
|---|---|---|
| 场景架构 | `novelos_pro_evaluate_work` | 检查定位、卷设计或剧本工作单缺项 |
| 连续性审计 | `novelos_pro_plan_chapter` | 现有交接缺关键出处，补查具名事实 |
| 卷级复核 | `novelos_pro_review_impact` | 拟改已批准旧稿，查受影响章节 |

已有同版回执时直接复用。格式、编译、字数、锁段、差异和派单占用默认走宿主直调。导入后核对子智能体能否看到上述具名权限。宿主未暴露时，用同名 CLI 直调并交回结果。

## 从卷纲到下一章

网文、竖屏短剧、长剧和漫剧可共用故事线，按各自媒体条件调度和验收。小说继续用批准章包及正式设定流程，剧本走分集、场次或分镜检查。交付可用本地 MCP 或 CLI 预检，正式终审使用真实读者反馈、桌读或分镜复核。参见 [作品立项与交付验收](templates/work-readiness.md)。

卷前用同平台、同读者、同作品阶段的材料比较题材，把点击和追读分开。再确定本卷读者承诺、世界规则的条件与代价、人物目标及底线。首章要求作者确认版本。每章只带为当前冲突选取的一至两条规则和人物卡。群像章再交二至五位角色的行动与彼此后果。参见 [立项与卷设计](templates/work-readiness.md) 和 [群像交接](templates/longform-handoff.md)。

作者可以在同一写作运行的任一已存改稿上再点段，保留各轮前后差异、失败稿和复审。整场或跨章问题先返到对应岗位。终审选择以候选哈希和当前选择凭据为准。参见 [作者点段返工](templates/author-rework.md)。

- FAST 复用批准卷卡，本机按需取证，选定主笔单稿，Sonnet 审计本章。前三章和抽检章加 Sonnet 盲读。
- STANDARD 在关系转折、换视角、时间跳跃或伏笔兑现时增加场景架构和独立盲读。场景结构已成立而人物选择或情绪转折卡住时，只派副写解这一处。两个岗位不重复做同一次场景准备。
- DEEP 只在跨章重排或未解决的跨章硬冲突时加 Neon 卷级复核。另开会话，只交相关证据和冲突问题。仍未决的事项交作者裁决。

只有终稿的持久变化需要合读多处证据时，才启用 `onStateChange` 指定的 Neon 岗位。已有简单差量或无变化时，直接由 Sonnet 与相关证据核对。作者确认正式状态。同一基准和输入可复用已有工具和复核回执。

本机章节运行对计划内前置岗位和主笔分别发一次派单凭据。副写只交三项各最多 125 字符的要点，主笔只收最多 3,600 字符的章包。盲读按原句找出戏原因，局修只改锁定段。两轮仍有同一问题便回导演。建议预算与 FeelFish 实际扣分分开记录。绕过本机流程的客户端对话不受本机派单计数约束。

MCP 只读取授权 vault 里最新批准的快照，按事实键返回值、来源章节、原文引句和稿件哈希。缺事实或基准版本漂移时停止写手交接。跨章风险由导演从卷纲中提取，调度工具负责按规则分流。同一基准、同一输入的工具结果可直接复用。涉及模型判断的实际分派及积分结算由 FeelFish 执行。

已批准的承诺和伏笔可登记故事线与预计兑现章。工具提示活跃线和到期事项，到期触发关键章路径。修改已批准旧章前，先预览需重审的直接依赖、未登记依赖和后续基准。影响预览保留已批准记录，实际改稿和重新审批由作者决定。

导演处理到期伏笔后，由 MCP 直接从快照编译开写章包。实际捕获的回执通过本地 CLI 登记，与章包及原稿核对。编辑后重验最终稿，提交有逐字依据的连续性报告，关键章加独立读感。作者用本地 review 查看原稿、差异、状态提案、报告和待裁决意见。详细操作见 [长篇交接](templates/longform-handoff.md) 和 [回执与正式状态](templates/acceptance-and-runtime.md)。

本版验收覆盖离线打包、逐岗配置、只读取证、跨章调度和批准流程，还有 24 章卷线及下一卷候选的合成夹具回归。账户可用性、FeelFish 实际调度、真实整卷质量和上游参数待实测。
