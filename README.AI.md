# Interview Lens ｜ AI 修改导航

与 [README.md](README.md) 共用 M01–M20。收到“改 M08”时搜索 `### M08`，先确认用户要改的行为，再根据该节的文件和符号查看当前实现。编号是沟通入口，跨模块时按实际数据流跟进。文件链接指向源码，符号用编辑器搜索，不依赖固定行号。

## L0 入口与状态

- 目录分工见 [按功能找代码](README.md#按功能找代码)。界面组件和对应样式放在同一功能目录。通用组件放在 `app/shared/`，跨功能的数据类型与数据库入口保留在 [lib/domain.ts](lib/domain.ts) 和 [lib/db.ts](lib/db.ts)。`lib/voice.py` 按运行时路径加载，移动前检查 [语音接口](app/api/voice/route.ts)。
- 修改路径时同时检查 `tests/background.cjs` 的模块模拟和 `tests/finish-live.mjs` 的内嵌入口。后者从项目根目录解析。测试仍统一放在 `tests/`。

- Windows Electron 桌面应用。启动器 [desktop/launch.cjs](desktop/launch.cjs) → [desktop/main.cjs](desktop/main.cjs) → [desktop/dev-server.cjs](desktop/dev-server.cjs)。开发版使用本机端口 `3214`，安装版使用 `3213`。桌面端注入访问凭据。独立浏览器和旧端口脚本不适合作为验收入口。
- [app/page.tsx](app/page.tsx) 的 `Home` 管理 `view`。0 工作台、1 历史、2 岗位、3 偏好、4 新面试、5 导入已有面试、6 详情。导航和工作区请求在这里，通用样式见 [app/layout.tsx](app/layout.tsx)、[app/shared/style.css](app/shared/style.css)、[app/review/review.css](app/review/review.css)。
- [app/interview/interview.tsx](app/interview/interview.tsx) 的 `Interview` 管理详情。界面第 1–4 步对应内部 `stage` 2–5。第 2 步的 `showRecord` 决定展示实时面试还是材料确认。切换材料不应提前开始分析。
- 新建流程为 M02 → M03/M04/M05 → 实时 M06–M10 → 选材 M11 → 后台 M13 执行 M12 → 人工 M14 → 导出 M15。已有转录从 M02 进入 M11。桌面和配置见 M16–M18，界面动效见 M19，QQ 邮箱同步见 M20。
- 面试演示尽量缩小改动范围。保留用户已有修改与数据。普通开发验证用开发版，不需要生成安装包。

## L1 按编号定位

<a id="m01"></a>

### M01 工作台与历史记录

首页与历史共用记录集合。首页限制在展示时做，别截断工作区数据。按候选人及场次打开详情，保留任务状态和未读提示。

- [app/page.tsx](app/page.tsx)　`Home`、`go`、`historyLine`
- [app/review/analysisTasks.tsx](app/review/analysisTasks.tsx)　`label`、`badge`
- [app/review/review.css](app/review/review.css)

**验收**　录入四场虚构面试，首页和历史分别核对数量。点开后核对候选人。　[domain](tests/domain.test.ts)、[studio](tests/studio.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m02"></a>

### M02 材料导入与分类

导入时先在本机提取正文，再识别类型。核对 UI 手动改类和草稿恢复。已有面试详情内追加记录走 M11，导入内部标准走 M04。

- [app/page.tsx](app/page.tsx)　`files`、`submit`
- [lib/materials/readers.ts](lib/materials/readers.ts)　`readResume`
- [lib/providers/assistant.ts](lib/providers/assistant.ts)　`classify`
- [lib/materials/resume.ts](lib/materials/resume.ts)　`extract`、`redact`
- [lib/materials/json.ts](lib/materials/json.ts)　`jsonMaterial`

**验收**　分别导入简历、岗位、转录和标准文件。检查分类可修正，标准不混入候选人材料。　[studio](tests/studio.test.ts)、[transcript](tests/transcript.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m03"></a>

### M03 常用岗位与固定必问

岗位模板、岗位说明与固定题由这里维护。专业考点优先使用岗位配置，再看通用设置和岗位线索。改模板不回写历史场次。

- [app/page.tsx](app/page.tsx)　`JobForm`、`selectJob`、`duplicates`
- [lib/preparation/axes.ts](lib/preparation/axes.ts)　`professional`
- [lib/preparation/outline.ts](lib/preparation/outline.ts)　`outline`、`questionKey`
- [app/api/route.ts](app/api/route.ts)　`describe`、`job`

**验收**　保存模板后新建一场，确认必问未丢失。再修改模板，旧场次不变。　[axes](tests/axes.test.ts)、[planning](tests/planning.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m04"></a>

### M04 考察标准与工作偏好

三个维度固定。默认专业能力随岗位产生，通用专业考点最多 5 项，另两组各 1–10 项。按名称映射本地标签。定义、等级、建议问法保留在本机。新建场次保存适用标准，旧场次不套用新模板。常规设置另有只对本次会话有效的 TXT。

- [app/settings/standardsEditor.tsx](app/settings/standardsEditor.tsx)　`StandardsEditor`
- [lib/preparation/standards.ts](lib/preparation/standards.ts)　`parseStandards`、`validate`、`axisFor`、`standardText`
- [lib/preparation/privateAxes.ts](lib/preparation/privateAxes.ts)　`localLabels`、`modelInput`
- [app/page.tsx](app/page.tsx)　`templateStandards`
- [app/api/route.ts](app/api/route.ts)　`parseStandards`、`localStandards`
- [app/settings/preferences.css](app/settings/preferences.css)

**验收**　用虚构文档预览、取消、保存和恢复默认。比较新旧两场的题目归属和评分参考。　[standards](tests/standards.test.ts)、[axes](tests/axes.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m05"></a>

### M05 面试准备与提纲

通常按专业、潜力、价值观 3/2/1 安排六道核心题。固定必问优先，补充题仍在题库中。改数量要联查生成约束、名额、点题映射、M09 的 core 和翻页。展示次序不能替代原始考点索引。

- [app/interview/interview.tsx](app/interview/interview.tsx)　`sequence`、`wording`
- [lib/preparation/planning.ts](lib/preparation/planning.ts)　`plan`、`dimension`
- [lib/preparation/axes.ts](lib/preparation/axes.ts)　`framework`、`targets`
- [lib/providers/model.ts](lib/providers/model.ts)　`prepare`
- [lib/preparation/overview.ts](lib/preparation/overview.ts)　`localOverview`
- [lib/live/coverage.ts](lib/live/coverage.ts)　`orderCore`
- [app/api/route.ts](app/api/route.ts)　`create`

**验收**　本地与模拟模型各跑一次，覆盖固定必问超过六道、缺少简历、点击速览定位题目。　[axes](tests/axes.test.ts)、[planning](tests/planning.test.ts)、[methods](tests/methods.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m06"></a>

### M06 音频采集与灵敏度

16 kHz 单声道，100 ms 一帧。线上系统声为候选人、麦克风为面试官。线下共用麦克风标待核对。每路独立学习底噪，线上面试官至少 3 帧、其余 2 帧。默认不保存录音文件。当前没有 Silero VAD。

- [app/live/capture.ts](app/live/capture.ts)　`capture`、`speechFrame`、`minFrames`、`flush`
- [lib/live/audioGate.ts](lib/live/audioGate.ts)　`audioGate`
- [public/pcm-worklet.js](public/pcm-worklet.js)　`PcmWorklet`
- [desktop/main.cjs](desktop/main.cjs)　`setDisplayMediaRequestHandler`

**验收**　比较安静、持续风扇、短促敲击与正常语音。两路互不抬高阈值。真实设备另测轻声提问。　[noise](tests/noise.test.ts)、[live](tests/live.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m07"></a>

### M07 语音转写与断线恢复

本地由 Python 工作进程处理，千问经本机接口转发。区分临时识别和已定稿文本。检查失败回退、重连、停止时最后一段和重复片段。密钥与代理见 M16。

- [app/live/capture.ts](app/live/capture.ts)　`recognize`、`capture`
- [lib/live/cloudSpeech.ts](lib/live/cloudSpeech.ts)　`streamSpeech`、`recover`、`requestSpeech`
- [app/api/qwen/route.ts](app/api/qwen/route.ts)　`POST`
- [lib/providers/qwen.ts](lib/providers/qwen.ts)　`openQwen`、`endpoint`
- [app/api/voice/route.ts](app/api/voice/route.ts)　`worker`
- [lib/voice.py](lib/voice.py)
- [app/live/live.tsx](app/live/live.tsx)　`channels`

**验收**　模拟千问断线与恢复，检查本地回退、声道状态、无重复转录和末句保存。　[qwen](tests/qwen.test.ts)、[live](tests/live.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m08"></a>

### M08 转录过滤、合并与显示

先判有效发言，再按同人、间隔不超过 4 秒、合计不超过 600 字符合并，最后按窗口过滤。面试官单独附和不打断回答。待核对仍显示。隐藏真实问题不改变分块或 AI 上下文。原始行与时间戳保留，实时记录在分析副本过滤。

- [lib/live/live.ts](lib/live/live.ts)　`usefulSpeech`、`validTurn`、`blocksOf`、`inView`
- [app/live/live.tsx](app/live/live.tsx)　`effective`、`shown`
- [app/live/floating.tsx](app/live/floating.tsx)　`visible`
- [lib/materials/records.ts](lib/materials/records.ts)　`visibleRecord`、`analysisInput`
- [app/interview/recordPanel.tsx](app/interview/recordPanel.tsx)　`updateLine`

**验收**　输入“我负责 → 面试官嗯嗯 → 验收 → 面试官为什么 → 没有”。先合并、再分块，保留否定。切换两个窗口并核对原始片段。　[noise](tests/noise.test.ts)、[follow](tests/follow.test.ts)、[records](tests/records.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m09"></a>

### M09 主问题、智能追问与 Chat

顶部只有一个主问题。追问由按钮或快捷键触发。手选优先，否则用最近完整回答和之前的面试官提问，缺少实际问题再参考提纲。Chat 单独返回，建议和 Chat 都不能当成候选人原话。

- [app/live/live.tsx](app/live/live.tsx)　`chooseQuestion`、`generate`、`selectedRow`、`core`
- [lib/live/live.ts](lib/live/live.ts)　`followFocus`、`hints`
- [app/api/route.ts](app/api/route.ts)　`followFocus`、`interviewerQuestion`
- [app/live/floating.tsx](app/live/floating.tsx)　`generate`

**验收**　故意让真实提问和提纲不同。先选旧回答，再取消并追问。检查两个请求的目标及 Chat 不入转录。　[follow](tests/follow.test.ts)、[live](tests/live.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m10"></a>

### M10 考察进度与手动刷新

有效转录触发本地匹配，AI 追问可补充引用，手动更新只核对证据。按未涉及、建议深挖、已有证据显示，只计最后一种。无新转录不重复请求。点击考点切主问题，补充题记住原位置。进度不直接写入面后报告。

- [app/live/refreshCoverage.tsx](app/live/refreshCoverage.tsx)　`RefreshCoverage`
- [app/live/live.tsx](app/live/live.tsx)　`refreshProgress`、`extra`
- [app/live/floating.tsx](app/live/floating.tsx)　`axisBar`
- [lib/live/coverage.ts](lib/live/coverage.ts)　`coverage`、`mergeCitations`
- [app/api/route.ts](app/api/route.ts)　`refreshCoverage`

**验收**　在主窗口发起刷新，在浮窗检查加载与重复点击。期间触发追问，验证没有覆盖。点补充题后检查前后导航。　[coverage](tests/coverage.test.ts)、[refresh](tests/refresh.test.ts)、[axes](tests/axes.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m11"></a>

### M11 面试记录与材料确认

结束时先等转写收尾，保存实时记录，成功才清草稿。可保存多份，每次分析只选一份。用 recordId 和 recordVersion 核对来源，手工修正的发言人要保留。旧记录按原材料读取。

- [app/live/live.tsx](app/live/live.tsx)　`end`、`complete`
- [app/interview/interview.tsx](app/interview/interview.tsx)　`finishLive`、`store`
- [app/interview/recordPanel.tsx](app/interview/recordPanel.tsx)　`RecordPanel`
- [lib/materials/records.ts](lib/materials/records.ts)　`recordsFor`、`analysisInput`、`currentSource`
- [app/api/route.ts](app/api/route.ts)　`recordVersion`、`selectedRecord`

**验收**　测试只有实时、只有导入、两者并存。模拟保存失败、重试、单麦克风、切换材料后重新分析。　[结束面试](tests/finish-live.mjs)、[records](tests/records.test.ts)、[transcript](tests/transcript.test.ts)、[noise](tests/noise.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m12"></a>

### M12 面后分析与证据核对

从 M11 选中的记录重新分析。仅面后模型分析开启深度思考。先有本地判断，再核对模型给出的行号、说话人和连续原文。摘要和笔记标明间接来源。实时进度与面后结果可能不同，缺失证据不等同低分。

- [app/api/route.ts](app/api/route.ts)　`analyze`、`thinking`
- [lib/providers/model.ts](lib/providers/model.ts)　`ask`
- [lib/materials/transcript.ts](lib/materials/transcript.ts)　`split`、`verifiedSpeakers`
- [lib/review/evidence.ts](lib/review/evidence.ts)　`local`、`safe`
- [lib/review/verify.ts](lib/review/verify.ts)　`verifyFindings`、`discoveries`
- [lib/review/perspective.ts](lib/review/perspective.ts)　`factsFor`
- [app/review/scorecard.tsx](app/review/scorecard.tsx)　`Popup`

**验收**　分别测试角色错配、伪造引用、模型失败、纯摘要和有矛盾的两条回答。核对原因与引用。　[evidence](tests/evidence.test.ts)、[transcript](tests/transcript.test.ts)、[perspective](tests/perspective.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m13"></a>

### M13 后台任务与通知

任务按工作区、候选人及场次区分。启动返回 token，轮询完成再提交。提交前比对原场次快照，避免覆盖新材料。切换页面可继续，完全退出会中断。通知避免包含候选人的敏感内容。

- [app/review/analysisTasks.tsx](app/review/analysisTasks.tsx)　`useAnalyses`、`taskKey`、`launch`
- [app/page.tsx](app/page.tsx)　`analyses`
- [app/api/route.ts](app/api/route.ts)　`analysisStatus`、`commitAnalysis`、`baseline`
- [desktop/main.cjs](desktop/main.cjs)　`Notification`
- [desktop/preload.cjs](desktop/preload.cjs)

**验收**　模拟两场逆序完成、切换页面、最小化、失败重试、材料中途变化，核对报告不会串场。　[后台任务](tests/background.cjs)、[桌面回归](tests/desktop.mjs) · [返回模块地图](README.md#按界面找模块)

<a id="m14"></a>

### M14 人工评分与评分理由

每个维度由人选择 1–5 分或证据不足。分档和提醒仅作参考，不能按覆盖率或内部等级换算。改变评分后检查反馈刷新和确认条件。

- [app/review/scorecard.tsx](app/review/scorecard.tsx)　`Scorecard`、`bands`
- [app/interview/interview.tsx](app/interview/interview.tsx)　`grade`
- [lib/review/perspective.ts](lib/review/perspective.ts)　`secondView`、`reasonGroups`
- [app/api/route.ts](app/api/route.ts)　`insufficient`、`rationale`
- [app/review/review.css](app/review/review.css)

**验收**　切换三个维度，保存草稿并重开。检查分数、理由、证据不足状态及待确认提示。　[perspective](tests/perspective.test.ts)、[evidence](tests/evidence.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m15"></a>

### M15 反馈确认、复制与导出

综合评价、专业能力、潜力素质、价值观、待核实事项共五栏。custom 标记人工修改。重新分析保留人工内容并重置确认。正文供粘贴，完整报告包含身份、评分和结论。没有接入 Moka 接口。

- [app/interview/interview.tsx](app/interview/interview.tsx)　`writeParts`、`editPart`、`copy`、`download`
- [lib/review/feedback.ts](lib/review/feedback.ts)　`headings`、`sections`、`body`、`refresh`、`complete`
- [lib/providers/assistant.ts](lib/providers/assistant.ts)　`audit`
- [app/api/route.ts](app/api/route.ts)　`confirmed`、`custom`

**验收**　手改一栏后更新评分、重分析，再确认并对照两种复制内容和导出文件。　[studio](tests/studio.test.ts)、[evidence](tests/evidence.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m16"></a>

### M16 模型、密钥与网络

区分配置、启用、验证、网络可达。DeepSeek 可用个人或服务端密钥。千问可切回本地。智能连接优先直连，再按可用代理回退。已保存的个人密钥仅显示尾号，首次读取旧密钥可能无验证记录。

- [app/settings/keyStatus.tsx](app/settings/keyStatus.tsx)　`KeyStatus`、`useReceipt`
- [app/page.tsx](app/page.tsx)　`verifyKey`、`clearKey`
- [app/settings/speechSettings.tsx](app/settings/speechSettings.tsx)　`SpeechSettings`、`NetworkSettings`
- [lib/live/cloudSpeech.ts](lib/live/cloudSpeech.ts)　`saveAccess`、`recoverAccess`
- [lib/providers/providerNetwork.ts](lib/providers/providerNetwork.ts)　`routes`、`connectProvider`
- [app/api/route.ts](app/api/route.ts)　`network`、`verifyKey`
- [desktop/main.cjs](desktop/main.cjs)　`safeStorage`

**验收**　仅用模拟密钥。验证停用后复测、失败更换、加密恢复、清除和代理切换。　[桌面回归](tests/desktop.mjs)、[qwen](tests/qwen.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m17"></a>

### M17 悬浮窗、快捷键与窗口行为

悬浮窗复用主窗口的题目、转录与追问状态，显示范围可独立选择。系统快捷键由 Electron 注册。变更按键需同步监听、按钮提示、帮助、测试和两份文档。关闭主窗口收至托盘，最小化留在任务栏。

- [app/live/floating.tsx](app/live/floating.tsx)　`Floating`、`createPortal`
- [app/live/overlayStyle.ts](app/live/overlayStyle.ts)　`overlayStyle`
- [app/live/live.tsx](app/live/live.tsx)　`onKey`
- [app/live/live.css](app/live/live.css)
- [desktop/main.cjs](desktop/main.cjs)　`keys`、`setWindowOpenHandler`
- [desktop/preload.cjs](desktop/preload.cjs)
- [app/settings/desktop.tsx](app/settings/desktop.tsx)

**验收**　验证开关浮窗、透明度、快捷键、两个窗口最小化与恢复。确认切题同步且无重复请求。　[桌面回归](tests/desktop.mjs) · [返回模块地图](README.md#按界面找模块)

<a id="m18"></a>

### M18 桌面启动、数据库与备份

数据目录由工作区绑定决定。SQLite 保存工作区 JSON 与 rev，偏好和未提交草稿还涉及本机存储。备份数据库、偏好与草稿、加密凭据是三条路径。恢复使用独立副本，兼容旧场次结构。

- [desktop/launch.cjs](desktop/launch.cjs)
- [desktop/main.cjs](desktop/main.cjs)　`backup`、`restore`
- [desktop/dev-server.cjs](desktop/dev-server.cjs)
- [desktop/store.cjs](desktop/store.cjs)　`inspect`
- [app/settings/desktop.tsx](app/settings/desktop.tsx)　`Transfer`
- [lib/domain.ts](lib/domain.ts)　`upgrade`、`visible`
- [lib/db.ts](lib/db.ts)　`load`、`save`
- [app/api/route.ts](app/api/route.ts)　`reply`

**验收**　使用隔离工作区或数据库副本，验证历史兼容、版本冲突、备份恢复与偏好往返。不要覆盖正在使用的数据库。　[domain](tests/domain.test.ts) · [返回模块地图](README.md#按界面找模块)

<a id="m19"></a>

### M19 界面动效与减少动画

从「工作偏好 → 常规设置 → 我的工作方式 → 界面动效」切换。默认标准，轻量只做短淡入和颜色变化，关闭保留静态状态。系统减少动态效果优先，保留本机选择。切换无需重启。

- [public/motion.css](public/motion.css)　主窗口与浮窗共用原生 CSS。按 `data-motion` 区分模式。导航和切题共用 `--slide`，只改导航速度时在 `.navLinks` 上覆盖该变量。[app/layout.tsx](app/layout.tsx) 和 [app/live/floating.tsx](app/live/floating.tsx) 分别加载样式。
- [app/shared/motion.tsx](app/shared/motion.tsx)　`useMotion`、`MotionContext` 处理系统偏好和实际模式。[app/page.tsx](app/page.tsx) 的 `motionSettings` 提供设置入口。[app/settings/desktop.tsx](app/settings/desktop.tsx) 在偏好备份中读写 `lens-motion`，旧备份可不含该字段。
- `useIndicator` 测量选中按钮，在尺寸或选择变化后更新位置。侧栏见 M01，阶段栏见 [app/interview/interview.tsx](app/interview/interview.tsx)，评分维度见 [app/review/scorecard.tsx](app/review/scorecard.tsx)。后台等待和完成反馈见 [app/review/analysisTasks.tsx](app/review/analysisTasks.tsx)。
- [app/live/live.tsx](app/live/live.tsx) 和 [app/live/floating.tsx](app/live/floating.tsx) 共用切题方向、`ProgressCount` 和 `Wave`。只对新段落标记 `data-incoming`。音量条通过 [app/live/capture.ts](app/live/capture.ts) 和 [lib/live/audioGate.ts](lib/live/audioGate.ts) 的回调读取音量，`useMeter` 更新样式变量。调整动效时保留原有语音判定、合并和追问规则。

**02 水晶精灵的修改入口**

| 界面 | 文件和职责 |
|---|---|
| 共用外形 | [Crystal.tsx](app/shared/Crystal.tsx) 内联 SVG。每个实例用 `useId` 隔离渐变和裁剪路径。`place` 控制尺寸用途，`mood` 控制表情。 |
| 侧栏、工作台、生成任务 | [page.tsx](app/page.tsx) 中的侧栏使用 `Aperture` 光圈图标，样式见 [style.css](app/shared/style.css) 的 `.logo`。精灵使用 `home` 和 `status`。仅工作台在标准模式下响应指针和点击。`invitations` 是待确认数量，不读取邮件内容。 |
| 分析等待、完成和失败 | [analysisTasks.tsx](app/review/analysisTasks.tsx) 的 `panel`、`alert`、`inline` 与 `mood`。保留耗时、重试、返回及通知动作。 |
| 悬浮窗标题栏 | [floating.tsx](app/live/floating.tsx) 的 `overlay`。追问和进度更新优先显示思考状态，转写时使用 [useMeter](app/shared/motion.tsx) 已有音量更新 `--voice`，不增加音频采集。 |
| 尺寸和动画 | [motion.css](public/motion.css) 的 `.crystal`、`.cr-home`、`.cr-overlay` 与 `cr` 开头的关键帧。主窗口和悬浮窗共用。轻量、关闭和系统减少动态效果禁用精灵动画与指针跟随。 |

**验收**　运行 `npm run smoke` 检查模式切换、重载、系统减少动画、侧栏位置、悬浮窗音量和分析状态。手动验证工作台眼睛跟随指针、点击弹跳和静态模式。手动核对缩放窗口后的高亮、上下题方向、合并发言不重复淡入。关闭动效后仍能辨认录音、分析和评分状态。　[桌面测试](tests/desktop.mjs) · [返回模块地图](README.md#按界面找模块)

<a id="m20"></a>

### M20 QQ 邮箱同步与待确认面试

从工作偏好连接个人 QQ 邮箱。新邮件先进入本机加密的待确认队列。用户在 M01 工作台打开后复用 M02 材料表单、M03 岗位模板，确认后调用 M05 出题。原手动草稿独立保留。

- [desktop/mailbox.cjs](desktop/mailbox.cjs)　`mailbox`、`connect`、`sync`、`action`。固定使用 imap.qq.com 的 993 TLS 端口，只读 INBOX。首次或 UIDVALIDITY 更换时以 UIDNEXT 建立新起点。按账号保存游标，按批提交。每次同步使用独立短连接，关闭自动 IDLE，完成后断开。启动、主窗口收到系统 `online` 事件、点击「立即同步」都触发同一增量流程。每轮结束后仅安排一个 180 秒定时器，普通网络错误沿用此间隔。断开账号时取消定时器，授权失败暂停自动同步。
- 诊断见开发版用户数据目录的 `mail/<工作区摘要>/sync.log`，使用 UTC 时间，只记录固定事件名和数量。`check.setup`、`check.startup`、`check.online`、`check.scheduled`、`check.manual` 分别对应验证配置、启动、网络恢复、定时和手动同步。用 `new.uids`、`invitation.saved` 核对导入结果。
- [desktop/invitations.cjs](desktop/invitations.cjs)　`qualifies`、`inspect`、`fields`。先筛信封，再读取匹配邮件，按账号、发件人和 Message-ID 去重。主题关键词、发件人限制、容量上限与附件选择都在这里。忽略取消、改期和回复类标题。不执行邮件指令，不自动访问外链。
- [desktop/main.cjs](desktop/main.cjs) 与 [desktop/preload.cjs](desktop/preload.cjs)　只允许可信主窗口调用邮箱接口。Electron safeStorage 加密保存配置、同步位置和待确认材料，按本机配置与工作区隔离。通知不展示候选人信息。不得将授权码回传渲染层、写入日志或放进模型请求。
- [app/settings/mail.tsx](app/settings/mail.tsx)　`MailSettings`、`useMailbox`、`PendingMail`、`matchInvitation`。通过 [readResume](lib/materials/readers.ts) 在本机逐份解析，解析后移除暂存附件。岗位名规范化后只匹配唯一同名项。样式在 [mail.css](app/settings/mail.css)。
- [app/page.tsx](app/page.tsx)　`openInvitation` 与 `submit`。确认后才提交材料，[app/api/route.ts](app/api/route.ts) 使用 [invitationId](lib/domain.ts) 防止重复创建。保存失败保留原邀请，成功后移除待确认材料。

**验收**　`npm test` 包含[筛选、网络恢复和增量测试](tests/mail.test.ts)。`node tests/mail-imap.cjs` 使用[本地模拟 IMAP 服务器](tests/mail-imap.cjs) 验证独立只读连接、三分钟定时调度、手动增量同步和日志脱敏。退出空闲开发版后执行 `node tests/mail-desktop.mjs`，使用[模拟邮箱与独立工作区](tests/mail-desktop.mjs) 验证手动同步、模拟网络恢复、收到邀请不会立即出题、重复邮件只建一条、岗位和简历正确、确认后保留原手动草稿。上述测试不验证真实 QQ 账号。　[返回模块地图](README.md#按界面找模块)

## L2 数据与接口契约

### 记录如何流动

1. [lib/domain.ts](lib/domain.ts) 定义 `Data.apps → Entry.sessions[index] → Session`。场次保存 `job`、`points`、`records`、`selectedRecord`、`review` 等。旧数据可能没有这些可选字段，检查 `upgrade`、`visible` 和 `recordsFor`。旧反馈对照见 [app/interview/rounds.tsx](app/interview/rounds.tsx)。
2. `Point.group` 决定维度，`axis` 用于识别考点，`name` 是显示名，`slot` 用于排序。实时引用的 `i` 和面后发现的 `p` 指向原考点数组。不要拿当前显示题号代替。面后文中的行号从 1 开始。校对记录的 `manual` 是原始行的零基索引，过滤前后需保留对应关系。
3. 实时路径为 `capture → Turn[] → validTurn / blocksOf → followFocus`。原始行另经 `formatTurns → finishLive → records` 保存。仅候选人视图只影响展示。追问与进度使用有效发言，分析用 `analysisInput` 重新生成所选记录的副本。
4. `Review` 关联 `recordId`、`recordVersion`，包括判断、引用、评分、评分理由、结论和反馈。重新分析要验证手工输入保留、确认状态重置。注意区分“没问到”“依据有限”“有明确行为”和“有矛盾”，都不直接等于分值。

### 请求速查

[app/api/route.ts](app/api/route.ts) 的 GET 读取工作区，POST 按 `op` 分发。常规写入走 `app/page.tsx` 的 `send` 队列，带工作区 `rev`。常规响应由 `reply` 返回 `rev / data / msg / extra / ai / localAxes`。实时、验证、分析轮询等有各自的响应格式，修改前检查调用点。

| 操作或路径 | 入口与注意事项 |
| --- | --- |
| `describe`、`job`、`create`、`prepare` | 岗位提取、保存、建档及准备。单场路径看 `task` 和 `direct`。本地题型和问法见 [lib/preparation/methods.ts](lib/preparation/methods.ts)。 |
| `live` | `refreshCoverage` 只请求证据。`chat` 返回回答。普通追问传 `followFocus`、`active`、`dialogue`、`summary`、`previous`。仅手动触发模型。 |
| `records` | 按材料 ID 新增或更新，已有材料校验版本，选中项须存在。旧的 `answers`、`history` 等分支与当前确认材料入口不同。 |
| `analyze` → `analysisStatus` → `commitAnalysis` | 后台模式以 token 关联内存任务。普通页面切换不停止任务。遇到 409 检查工作区版本、场次快照及材料版本，不能强行覆盖。 |
| `save`、`preference` | 保存评分与反馈，或写入反馈长度偏好。前者检查确认条件、手改标记与旧报告兼容。 |
| `parseStandards`、`verifyKey`、`network` | 公开材料经用户确认才整理。密钥验证与连接测试分开。 |
| [本地语音接口](app/api/voice/route.ts) / [千问接口](app/api/qwen/route.ts) | 音频上传独立于 JSON 工作区接口。千问通过 `x-op` 区分测试、开流、提交与关闭。 |

## L3 改动前核对边界

- **模型**　[lib/providers/model.ts](lib/providers/model.ts) 的 `ask` 统一处理结构化输出。面后分析传 `thinking: true`，默认模型由 `DEEPSEEK_MODEL` 或代码默认值决定，深度模型可由 `DEEPSEEK_DEEP_MODEL` 单独覆盖。别为了改追问延迟关掉面后推理。分析输入当前上限 65,000 字符，核对前端和接口两侧。
- **本机与云端**　[lib/preparation/privateAxes.ts](lib/preparation/privateAxes.ts) 做标签替换与部分标准拦截，不能保证识别所有敏感材料。模板可经本机 API 存入场次，模型入参应排除内部定义、等级、问法原文。只对用户明确同意的公开材料调用整理接口。检查简历脱敏、转录和自定义名称的传输边界。勿输出真实密钥或把凭据写入日志、测试、文档、截图。
- **持久化**　以桌面菜单显示的数据目录为准，不能假定当前工作区总在项目内。修改 `Session` 或 `Review` 时沿类型、接口校验、读旧数据、UI 展示和测试逐层核对。实时草稿用 `lens-live-` 前缀，模板读 `lens-standards-v1` 并兼容 `lens-common-v1`。凭据通过桌面安全存储或会话管理。
- **保留范围**　只改展示优先看组件和样式。若改过滤、录入或索引，检查追问、进度、保存、面后证据四个下游。新增考点类型时检查 M03/M04/M05/M10/M12/M14。

## L4 常见跨模块需求

| 需求 | 按顺序检查 | 验收反例 |
| --- | --- | --- |
| 不显示面试官，但保留真实问题 | M08 → M09 → M17 | 仅候选人界面下追问仍知道面试官问了什么 |
| 面试中证据带到面后 | M10 → M11 → M12 → M14 | 当前未继承。若新增，必须核对来源和版本，换材料不能沿用旧证据 |
| 修改考点或题量 | M04 → M05 → M09 → M10 | 补充题、固定必问和手动排序不能让引用错位 |
| 换模型或排查请求 | M16 → M07 或 M09/M12 | 千问与 DeepSeek 有各自凭据，网络可达不保证验证通过 |
| 调整确认后导出 | M14 → M15 | 单改导出不应覆盖手写反馈或修改评分 |

## L5 验证与交付

在已有运行环境的项目根目录执行。每节的专项测试只是起点，涉及组件联动时走桌面回归。

| 命令 | 覆盖 |
| --- | --- |
| `npm test` | 所有 `tests/*.test.ts`。也可用 `node_modules\.bin\tsx.cmd --test tests/noise.test.ts` 只跑一组。 |
| `node_modules\.bin\tsc.cmd --noEmit --pretty false` | 类型检查 |
| `.\.local\runtime-desktop\node.exe --experimental-sqlite --require tsx/cjs tests/background.cjs` | [模拟模型与临时数据库](tests/background.cjs)，验证服务端任务、冲突与报告保留 |
| `node tests/finish-live.mjs` | [模拟采集](tests/finish-live.mjs)，核对停止、保存失败和草稿保护，使用本机 Edge |
| `npm run smoke` | [桌面回归](tests/desktop.mjs)，隔离工作区和模拟音频。先从菜单完全退出空闲开发版，避免占用端口。 |
| `npm start` | 重开开发版。验证目标页面可见、操作可用。 |

使用虚构材料。旧的网页测试脚本不作为当前桌面入口。模拟回复不能证明实际密钥、付费服务或真实麦克风的效果。交付说明应列出改动模块、通过的检查和未验证的场景。

### 清理与归档

- `npm test` 只运行 `tests/*.test.ts`。旧网页测试移至 `tests/legacy/`，沿用旧端口与页面结构。复用测试场景前核对数据隔离，并优先迁入 [桌面回归](tests/desktop.mjs)。`tests/finish-live.mjs` 仍用于面试结束和保存失败测试。
- `npm run smoke` 通过 `desktop/launch.cjs` 选择开发版 Electron。直接运行 `tests/desktop.mjs` 的默认目标是 `.local/release/win-unpacked/` 中的打包程序，只有该产物存在时才可用。启动与代理问题分别看 M18、M16。
- 清理导入和组件参数后运行 `npx tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters`。移动文件后核对相对路径与两份 README 的模块链接。
- 先结束录制和后台任务，退出开发版后再清理构建缓存。仅清理已核实的缓存子目录。保护 `.env`（含构建副本）、数据库、加密凭据、模型、运行环境、备份及最新安装包与配套文件。开发版测试会重新生成部分缓存。

## L6 保持两份文档同步

- [README.md](README.md) 是给演示者的模块地图。每个编号链接到本文件的同名锚点，每节都有返回链接。已有模块保持编号。新增模块使用下一个空号。
- 改功能时，按编号同步更新用户能看到的操作、AI 入口文件、关键符号和验收场景。移动文件后检查相对链接。避免维护随提交变化的行号、组件总数及测试数量。
