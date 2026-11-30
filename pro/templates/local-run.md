# 本机章节运行

本机先取证、编译、留存原稿并核对版本。导演、编辑和独立审稿人只收到各自需要判断的材料。工具结果可通过任务文件交回 FeelFish 会话。

在安装包根目录用 Node.js 22 运行。将参数文件和 vault 放在自己的本机私有目录。命令最后一项也可写 `-`，从标准输入接收 JSON。

```powershell
node NovelOS/tools/pro/run.mjs prepare "D:/NovelOS/private-canon" "D:/NovelOS/local-task/prepare.json"
node NovelOS/tools/pro/run.mjs claim "D:/NovelOS/private-canon" "D:/NovelOS/local-task/claim.json"
node NovelOS/tools/pro/run.mjs capture "D:/NovelOS/private-canon" "D:/NovelOS/local-task/capture.json"
node NovelOS/tools/pro/run.mjs draft "D:/NovelOS/private-canon" "D:/NovelOS/local-task/draft.json"
node NovelOS/tools/pro/run.mjs audit "D:/NovelOS/private-canon" "D:/NovelOS/local-task/audit.json"
```

| 命令 | 交给本机的内容 | 返回 |
|---|---|---|
| `prepare` | `bookId`、新 `runId`、`plan`（`chapter`、`parentVersion`、`requiredFactKeys`、`risks`，可带 `activeThreads`、`sceneMode`）；再给从章务确认过的 `brief`、`dueDecisions`，需要时给 `castActions` 与 `preDraftRefs` | 没有定稿章务时先返回计划和 `planSha256`。需要前置判断时，返回待处理岗位。每份 `preDraftRefs[岗位ID]` 附 `planSha256`、`decision: PASS` 和实际审核记录的 `evidenceRef`。准备完成后返 `runSha256`、章包和调度单 |
| `claim` | 主笔用 `bookId`、`runId`、`runSha256`。前置任务用同一准备输入加 `preDraftRole` | 主笔 `DISPATCH_GRANTED`，前置岗位 `PRE_DRAFT_GRANTED`。相同岗位重复领取或按错顺序会停住 |
| `capture` | `bookId`、`runId`、`runSha256`、逐字 `raw`，以及可取得的 `finishReason` 和 `finishEvidence` | 原稿留存和交付状态。截断保留原文并停在这里。实际服务方结束回执仍由本地 `canon.mjs receipt` 登记 |
| `draft` | `bookId`、`runId`、`runSha256`、`rawSha256`、候选 `changes`（无状态变化时用空数组） | 审阅用的 `draftSha256`、候选、版本证明。准备返工版时另外交 `editReceipt` 和编辑返回的 `replacement` |
| `audit` | `bookId`、`runId`、`runSha256`、`report`。以 `quality-review.example.json` 为底稿，报告携带本次的 `draftSha256` 和实际独立判断 | 保存已审候选，含 `candidateSha256`、质量状态和选择用的 `eventSha256`。判退的稿仍可续改和查看 |
| `rework-plan` | `bookId`、`runId`、`runSha256`、欲继续返工的 `candidateSha256` 和 [点段问题](author-rework.md) | 逐字锁定这版的目标，返 `editReceipt`。结构或正式设定问题退回相应岗位 |
| `status` | `bookId`、`runId` | 已保存的运行凭据、原稿哈希、待审稿哈希、候选版本和当前选择 |

首次准备可从 `chapter-plan.example.json` 取章务字段，从 `chapter-handoff.example.json` 取 `brief` 和 `dueDecisions`。稿件和设定核查材料留在本机。主笔只收返回的 `packet`，审稿交当次候选与它使用的证据。

首章或 `startOfVolume: true` 时，先用 [卷设计示例](story-design.example.json) 查缺项并请作者确认。把 `authorDesign: { design, approval: { designSha256, authorRef }, focus: { rules, characters } }` 放进准备输入。只带本章相关的规则、角色目标、底线和声线。副写回执另外加 `note: { question, suggestion, tradeoff }`，每项至多 125 字符。导演把采纳部分合并进章包后才派主笔。

项目构建时固定主笔模型。计划可省略 `plan.writerModel`，填写时只能用它确认当前预设。只派 `dispatch.writer`，并核对 `dispatch.writerModel`。已抓取原稿时，重跑 `prepare` 返回 `RAW_ALREADY_CAPTURED`，继续读稿。作者决定换主笔时使用新预设和新 runId，旧稿保留。

本卷从第一份带设计版本的批准快照开始，每章复用本机保存的同一份作者确认记录，仅调整 `focus`。只有设计内容变化时才重新确认。跨卷或修订卷设计时，把上一份批准快照的 `designSha256` 填到新输入的 `authorDesign.replacesDesignSha256`。省略旧版本或指向其他版本会返回 `DESIGN_VERSION_MISMATCH`。

中断后先用 `status` 找回已保存的凭据，或用相同输入重跑同一个步骤。原稿按 runId 只保存一次。章节基准改变时重新计划并使用新的 runId。晚到的正式结束回执使原先的审阅凭据失效，重新运行 `draft` 后再提交相符的报告。

用 `canon.mjs rework-history` 查看本次和上一版的逐字差异。回退就重新选某个质量合格的旧版本，草稿和失败版依然保留。最后按 [作者终审](author-rework.md#同一写作运行的后续返工) 执行明确的选稿和批准；自动运行入口停在 `AUTHOR_REVIEW_REQUIRED`。

## 同一章或同一集的重复派单

同一 vault 下，小说按书、章和批准基准保留主写名额；剧本按作品、载体和稳定的单元 ID 保留名额。已领取时返回原运行 ID 和 `claimSha256`，换会话、换 runId、修改剧本工作单都不会重新获得许可。1.18.0 留下的小说派单也会核对。保留历史运行，先查子会话和原稿。确需整稿重写时，作者确认上一请求已结束，再以新 runId 传 `takeover: { previousClaimSha256, priorRequestsEnded: true, authorRef }`。这个确认由作者或可验证的宿主结果提供；工具本身看不到远端请求状态。

剧本使用 `node NovelOS/tools/pro/run.mjs claim-script <vault> <input.json>`。输入包括原立项参数 `work`、本机计算的 `workPlanSha256` 和 `runId`。如工作单列了前置岗位，每项 `preDraftRefs[岗位ID]` 带工作单哈希 `workPlanSha256`、`decision: PASS`、实际 `evidenceRef`；副写另附三项短建议。普通单元可直接领取。不同用户或进程协作时指向同一 vault。

## 可选的章长复核

日常在 FeelFish 查看章节总字数。作者要对某章审核稿长时，在 `prepare` 的顶层输入加入目标。

```json
{ "lengthTarget": { "metric": "han", "min": 1800, "max": 2300 } }
```

这组数字是示例。选择 `han` 统计正文中的汉字，或用 `visible` 统计正文中的非空白字符。主笔收到章包和这一项短目标。章名、空白和协议尾标会在复核时排除。出稿、返工按本轮候选的哈希计量。超过或低于区间会在终审看到 `REVIEW_REQUIRED`，确认取舍后用现有批准命令的 `--author-notes-reviewed`。未填目标的运行不执行额外字数复核。
