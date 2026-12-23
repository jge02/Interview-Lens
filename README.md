# Interview Lens 面试证据核对工作台

从简历主张生成分类问题，核对每条候选人回答能支持的判断，输出人工确认后的反馈。仅用虚构材料。工作台不做招聘流转、多人授权、自动评分和录用决定。

> 给 AI 助手看的代码导航与定位文档见 [README.AI.md](README.AI.md)。本文件面向人：先讲怎么跑，再按模块讲清每部分代码做什么，最后是产品行为说明。

## Windows 双击启动

1. 完整解压到可写目录。双击「启动 Interview Lens.cmd」，首次运行自动准备 Node.js、安装依赖并构建，之后会复用已安装的环境。
2. 浏览器自动打开工作台。进入「工作偏好 → 常规设置」，粘贴个人 DeepSeek API Key，点击「验证并启用」。也可直接使用本地模式。

源码版首次安装需要联网，使用 Windows x64 和 PowerShell。保留启动窗口，按 Ctrl+C 停止。新安装使用项目 .local 里的 SQLite，使用同一浏览器和地址访问历史记录。设置 DATABASE_URL 时使用已有 PostgreSQL。个人密钥保存在当前标签页的 sessionStorage，优先于服务端配置，清除后恢复服务端配置。验证通过 DeepSeek 模型列表接口进行，模型调用还需要可用额度。

## PostgreSQL 本地启动

准备 Node.js 22、npm 与已启动的 Docker Desktop（Linux 容器）。在解压目录打开终端，以下命令在 Windows PowerShell 中可用。

1. 运行 `npm ci` 安装锁定依赖。
2. 运行 `Copy-Item .env.example .env`（已有配置时跳过）。如需模型，在本机编辑 .env 的 DEEPSEEK_API_KEY。密钥仅保存在服务端，切勿提交。默认模型 deepseek-flash 可通过 DEEPSEEK_MODEL 修改。不配置时按本地规则出题。
3. 运行 `npm run local`，打开 http://127.0.0.1:3211 。数据库端口为本机 55432。端口已占用时先检查是否已有应用在运行。

Linux 第二步使用 `cp .env.example .env`。改代码时用 `npm run dev`（3000 端口）。在 Windows 重新生成 Prisma 客户端或重新构建前先关闭旧服务，以免 DLL 被锁定。仅重启已构建的应用使用 `npm start`。如 npm 下载超时，请检查本机 IPv4/IPv6 和镜像连通性。

## 模块地图

项目是一个 Next.js 单页应用，按职责分六块：

1. **页面层** `app/*.tsx`：四个客户端组件，全部状态来自接口返回的 `data`。
2. **接口层** `app/api/route.ts`：唯一 API，GET 加载工作区，POST 按 `op` 分发。
3. **业务逻辑层** `lib/*.ts`：纯 TypeScript 函数（除 `readers.ts` 在浏览器运行、`db.ts` 连数据库），不依赖 React，可直接单测。
4. **数据层** `prisma/` + `lib/db.ts`：PostgreSQL 两张表，整个工作区是一个 JSON。
5. **浏览器端文件解析** `lib/readers.ts` + `public/readers/`：PDF、DOCX、图片 OCR、文本/字幕。
6. **测试与脚本** `tests/`、`assets.mjs`、`proxy.cjs`。

### 目录一览

```text
app/                    页面与接口
  page.tsx              单页外壳：导航、七个视图、导入草稿、send() 请求队列
  interview.tsx         面试详情：面试（速览+提纲）→ 分析与评分 → 反馈确认
  scorecard.tsx         三维度证据与评分板
  rounds.tsx            多轮/导入反馈对照表
  api/route.ts          唯一接口：GET 加载 / POST 按 op 分发
  layout.tsx            根布局与样式入口
  style.css / review.css
lib/                    业务逻辑
  domain.ts             领域类型 + seed / upgrade / visible
  planning.ts           轮次状态、本地出题与排序 plan()、跨轮线索 history()/context()
  outline.ts            岗位固定必问 + 生成题合并去重 outline()
  overview.ts           候选人速览类型 + 本地降级 localOverview()
  perspective.ts        依据聚合 factsFor()、第二视角 secondView()、理由分组 reasonGroups()
  assistant.ts          材料分类 classify()、摘要 summary()、反馈检查 audit()
  methods.ts            10 个固定核对方法、method() 归类、本地问法改写 adapt()
  evidence.ts           证据等级、本地规则 local()、引用校验 safe()、文本报告 report()
  verify.ts             模型结果强校验 verifyFindings()、提纲外发现 discoveries()
  transcript.ts         转录/笔记逐行解析、combine()、AI 发言人校验 verifiedSpeakers()
  resume.ts             简历字段提取 extract()、脱敏 redact()、本地基础题 questions()
  feedback.ts           固定五栏反馈 sections()/body()/refresh()/complete()
  model.ts              DeepSeek 调用 ask()、出题+速览 prepare()
  readers.ts            浏览器端读取 PDF/DOCX/图片 OCR/文本/字幕
  db.ts                 Prisma 读写（rev 乐观锁）
prisma/                 schema.prisma 与 migrations（001_init、002_invites）
public/readers/         pdf.js、tesseract 及字库（由 assets.mjs 生成）
tests/                  单测 *.test.ts 与 Playwright 脚本 *.mjs
assets.mjs              predev/prebuild 时把解析资源拷到 public/readers
proxy.cjs               可选 DeepSeek HTTP 代理
```

### 页面层 app/

| 文件 | 职责 | 关键位置 |
| --- | --- | --- |
| `page.tsx` | 单页外壳。`view` 0 工作台 / 1 历史记录 / 2 岗位库 / 3 工作偏好 / 4 面试准备 / 5 面试评价 / 6 面试详情。管理导入草稿（sessionStorage 持久化）、材料分类与表单校验；所有请求经 `send()` 串行队列发出，自动携带 `rev`。岗位库表单支持考察重点与固定必问。 | `Home`(32)、`jobHeading`(50)、`send`(133)、`submit`(198)、`work`(232)、`JobForm`(343) |
| `interview.tsx` | 面试详情，四个阶段：2 面试（候选人速览 + 提纲 + 逐题笔记/随手记 + 换一道）、3 面试材料（粘贴/上传/补充）、4 分析与评分（挂载 `Scorecard`）、5 反馈确认（五栏编辑、提交前检查、复制/导出）。笔记停笔约 500ms 自动保存；草稿按 `revision` 存入 sessionStorage。 | `Interview`(43)、笔记自动保存(77-109)、`run`(186)、速览(269-324)、评分板(354-390)、反馈(391-449) |
| `scorecard.tsx` | 按专业能力 / 潜力素质 / 价值观三个 tab 展示证据与评分：评价依据按主题聚合（`factsFor`），点击弹窗（`Popup`）查看原文、理由分组、修正判断、加入评分理由；1-5 分档位与行为示例、评分理由、本地标准匹配、同岗位匿名案例、第二视角提示（`secondView`）。 | `descriptions`(9)、`Breakdown`(23)、`Popup`(31)、`Scorecard`(52)、评分区(111-141) |
| `rounds.tsx` | 对照当前反馈与导入的历史评价（Moka 文本），解析三项分数与结论，提示分差 ≥2 或结论不一致，不自动合并。 | `compareRows`(10)、`Comparison`(26) |
| `layout.tsx` | 根布局、页面元数据、引入两份样式。 | - |

### 接口层 app/api/route.ts

- `GET /api`：读 cookie `lens`（uuid）或生成新 id，`db.load()` 后返回 `{ rev, data: visible(d), msg, extra, ai }`，并写回 httpOnly cookie。
- `POST /api`：要求 cookie、`Content-Type: application/json`、请求头 `x-lens: 1`；请求体上限 25 万字符；必须带当前 `rev`，不一致返回 409。响应同 GET，`msg` 为提示语，`extra` 用于回传候选人 id 或岗位整理结果。
- 支持的操作 `op`：`answers`（保存逐题笔记/随手记）、`preference`（简洁/详实）、`example`（匿名案例增删）、`describe`（AI 整理岗位）、`job`（保存岗位）、`history`（更新导入的历史反馈）、`create` / `prepare`（建档案并出题，或对已有档案重新出题）、`analyze`（证据核对与生成反馈）、`save`（保存草稿/确认反馈）。
- 模型调用统一由 `lib/model.ts` 发起；每个工作区每小时共享 25 次额度（`data.calls` / `data.since`）；未勾选或失败时回退本地规则并在 `msg` 中说明原因。模型请求耗时写入 `analysis.timing`、`sessions[i].prepareMs`，并附 `Server-Timing` 响应头。

### 业务逻辑层 lib/

| 文件 | 职责 | 关键导出 |
| --- | --- | --- |
| `domain.ts` | 全部领域类型；空数据、旧档案迁移（`upgrade`）、响应前裁剪隐藏字段（`visible`）；旧版轮次检查表的兼容函数。 | `seed`(85)、`upgrade`(88)、`visible`(118)、`empty`(75) |
| `planning.ts` | 三个维度与各轮重点；`status()` 计算记录状态；`history()`/`context()` 把前轮结果转成线索（导入的自由文本只暴露主题标记）；`plan()` 合并题池、按前轮证据与本次重点打分排序，选出 6 题并保证三个维度。 | `dimension`(8)、`status`(9)、`topic`(25)、`history`(26)、`context`(40)、`plan`(45) |
| `outline.ts` | 把岗位「固定必问」与生成题合并：相似问法去重、有岗位重点时按重点与维度覆盖补足到 6 题、重新定位速览里的 `fit.question`；直接分析模式最多保留 30 题。 | `questionKey`(4)、`outline`(10) |
| `overview.ts` | 候选人速览的数据结构与离线降级：技能词表匹配、项目摘录、岗位要求逐项对照（有相关经历/待核实/未提及）。 | `localOverview`(16) |
| `perspective.ts` | 评分页的本地分析：`factsFor()` 按主题聚合证据并去重行号；`secondView()` 根据评分与理由给出最多 2 条核对提示（不改分）；`historyGaps()` 识别历史反馈里的缺依据表述；`reasonGroups()` 把理由拆成已说明/未说明/有出入/判断边界。 | `evidenceStates`(6)、`factsFor`(41)、`secondView`(67)、`historyGaps`(119)、`reasonGroups`(129) |
| `assistant.ts` | 材料分类：文件名与文本特征 → 简历/岗位/面试转录/AI 摘要/会议笔记/历史评价/本地标准/待分类；`summary()` 生成面试准备模式的摘要；`audit()` 提交前检查（责任边界、数字来源、个人贡献、价值观依据、过于概括），最多 2 条。 | `kinds`(4)、`classify`(6)、`titleFrom`(21)、`summary`(31)、`audit`(43) |
| `methods.ts` | 10 个固定核对方法及解释文本；`method()` 把任意考点名归到方法；`adapt()` 在本地模式下按简历里的数字/项目改写指标口径与个人职责问法。 | `methods`(5)、`method`(17)、`adapt`(26) |
| `evidence.ts` | 证据等级（0 未找到 / 1 部分符合 / 2 符合要点 / 3 存在疑点）、报告拼接；`prompts()` 生成本地题；`safe()` 校验引用是否与原文逐字一致；`local()` 本地规则判定（固定必问关键词匹配、各主题正则要点、冲突检测）。 | `levels`(2)、`prompts`(36)、`safe`(82)、`local`(86)、`report`(217) |
| `verify.ts` | 模型逐项结果的强校验：每个考点恰好一项、行号须为可作证据的发言人、`quote` 或 `anchor` 须与原文匹配、笔记行归属对应题目、`check` 过滤评分/录用措辞；不合格项保留本地结果并记 `fallback`。`discoveries()` 校验最多 3 条提纲外发现。 | `verifyFindings`(22)、`discoveries`(51) |
| `transcript.ts` | 逐行解析并保留物理行号（含空行）：识别时间戳、角色表、匿名说话人、续行；按 `【面试转录】【会议转录】【AI 摘要】【会议笔记】【随手记】【逐题笔记 N】【提纲笔记 N】` 分段并记录来源；`verifiedSpeakers()` 校验模型提出的发言人识别行；`materialType()` 判断纯文本材料类型。 | `combine`(60)、`transcript`(64)、`split`(93)、`verifiedSpeakers`(102)、`materialType`(113) |
| `resume.ts` | 正则提取姓名、电话、邮箱、学校、学历、年限、公司、岗位；`redact()` 移除联系方式与姓名；`questions()` 本地生成个人贡献/结果验证/岗位情境三题。 | `extract`(2)、`redact`(67)、`questions`(77) |
| `feedback.ts` | 固定五栏反馈（综合评价、专业能力、潜力素质、价值观、待核实事项）的生成、拼装与刷新；人工改写的栏位（`custom`）会被保留；`complete()` 生成含姓名岗位分数结论的完整报告。 | `headings`(7)、`sections`(8)、`body`(38)、`refresh`(41)、`complete`(45) |
| `model.ts` | DeepSeek 调用：非思考模式、JSON 输出、45 秒超时、最多 2 次重试、可选计时；`preparationSchema` 校验「速览 + 六题」；`normalizePreparation()` 过滤非简历/岗位原文内容。 | `ask`(12)、`preparationSchema`(72)、`normalizePreparation`(76)、`prepare`(92) |
| `readers.ts` | 仅在浏览器运行。12 MB 上限；TXT/MD/SRT/VTT/CSV/TSV 自动识别 UTF-16/UTF-8/GB18030；DOCX 解压读 XML；图片走 Tesseract OCR（中英）；PDF 用 pdf.js 提取文字，文本过少的页渲染后 OCR，最多 12 页。 | `readResume`(21) |
| `db.ts` | `load()` upsert 并升级工作区；`save()` 以 `rev` 为条件的 `updateMany`，版本不符抛错（乐观锁）。 | `load`(5)、`save`(13) |

### 数据层 prisma/

- `Workspace`：`id`（即 cookie 里的 uuid）、`rev`（每次保存 +1）、`data`（JSON，整个工作区：档案、岗位库、偏好、匿名案例、调用计数）。
- `Access`：邀请/成员表（迁移 002 加入，当前主流程未使用）。
- 迁移：`prisma/migrations/001_init`、`002_invites`。数据结构演进靠 `domain.ts:upgrade()` 在读取时补齐旧字段。

### 测试 tests/

| 文件 | 方式 | 覆盖 |
| --- | --- | --- |
| `domain.test.ts` | `node:test` | 空工作台、旧档案迁移、简历提取、本地三题、跨轮跳过已问清项、`visible` 隐藏规则 |
| `evidence.test.ts` | `node:test` | 面试官提问/摘要/注入不算回答、引用精确匹配、指标冲突、会议笔记规则 |
| `transcript.test.ts` | `node:test` | 物理行号、角色表/时间戳、逐字校验与短摘录、`verifiedSpeakers`、字幕与来源识别 |
| `methods.test.ts` | `node:test` | 本地问法改写、笔记与多来源并存、五栏人工覆盖、`audit`、`discoveries` |
| `planning.test.ts` | `node:test` | 前轮线索不泄露分数结论、各轮侧重、旧报告迁移 |
| `perspective.test.ts` | `node:test` | 第二视角、依据聚合、历史缺据提醒、理由分组、`audit` 边界 |
| `studio.test.ts` | `node:test` | 材料分类与标准隔离、速览 schema 与降级、固定必问合并 |
| `workflow.mjs` | Playwright（需服务运行在 3211） | 仅凭笔记分析、笔记自动保存、混合材料、冲突引用、两种复制、人工覆盖、摘要 |
| `interview.mjs` | Playwright（需服务） | 岗位配置、固定必问、随手记、刷新恢复、仅笔记；`LIVE_AI=1` 时走模型 |
| `cases.mjs` | 直接 fetch `/api`（需服务） | 接口级 create / analyze / save 用例与本地规则期望 |
| `studio.mjs`（`npm run smoke`） | Playwright（需服务） | 材料导入、提纲、评分、反馈草稿、候选人速览、同岗位配置与移动布局 |
| `smoke.mjs` | Playwright（需服务） | 四种文件格式、面试流程、引用、确认、持久化、移动布局 |
| `recognition.mjs` | Playwright（需服务 + `LIVE_AI=1`） | 字幕匿名转录的 AI 发言人识别与保存重开 |
| `job.mjs` | Playwright（需服务 + 模型） | 岗位库 AI 提取、预览、保存与复用 |
| `rounds.mjs` | Playwright（需服务） | 直接转录、多来源、评价对照、三轮流转、移动布局 |

### 配置与部署

- `compose.yaml`：本地 PostgreSQL 16，映射本机 55432。
- `compose.cloud.yaml` + `Dockerfile`：应用容器构建、启动前 `prisma migrate deploy`，`SECURE_COOKIE=true`。
- `.env.example`：`DATABASE_URL`、`DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL`、`SECURE_COOKIE`。
- `assets.mjs`：`predev`/`prebuild` 自动把 pdf.js worker、cmaps、标准字体、tesseract worker/core 与中英字库复制到 `public/readers/`。
- `proxy.cjs`：仅给 `https://api.deepseek.com/` 请求注入 `LENS_PROXY` 代理。
- `next.config.mjs`：关闭开发指示器，固定 CPU 数；`dev` / `build` 使用 `--webpack`。

### 一次完整流程

```text
导入（page.tsx）：files()/pasted() → classify() → 草稿（sessionStorage）
生成（submit → op=create）
  ├ plan()：prompts() + questions() + 各轮题池排序
  ├ prepare()：DeepSeek 一次返回 速览 + 6 题（失败则本地）
  ├ adapt() + outline()：按简历改写、并入岗位固定必问与考察重点
  └ 写 sessions[index]；extra = 候选人 id
面试（interview.tsx 阶段 2）：速览 + 提纲 + 逐题笔记/随手记（500ms 自动保存）→ op=answers
分析（阶段 3 → op=analyze）
  split() → local() → [ask() → verifiedSpeakers() → verifyFindings()] → discoveries()
  → summary()（任务模式）/ report() → refresh() → 写 review
评分（阶段 4，scorecard.tsx）：factsFor() + secondView() + audit() → op=save
反馈（阶段 5）：sections()/body()/complete() → 确认 → 复制/导出
```

## 两个入口

- 面试准备。选择常用岗位并粘贴或导入简历，按需补充本次重点。面试页显示候选人速览与问题，点击「记回答」或「添加其他面试笔记」。笔记自动保存。「去分析与评分」先进入材料页，可补充转录或摘要，也可只保留笔记。点击「生成面试评价」后开始分析。
- 面试评价。有转录或笔记即可单独开始，不用补录前面轮次。可一起放入简历和岗位。转录建议每行一位发言人。支持「面试官：王甲」「候选人：陈乙」的角色表和「[00:01:02] 陈乙：回答」格式。说话人 A/B 由 DeepSeek 自动识别，无法确认的转录行不作为候选人原话。笔记按事项分行。支持转录、AI 摘要与笔记混合使用。按文件类型、标题和发言人标记识别来源。多段粘贴时，建议单独一行写【面试转录】、【AI 摘要】或【会议笔记】分隔。缺少标记的纯文本可能会识别为笔记，检查来源后再使用。
- 两个入口共用一份当前导入草稿。支持文本、字幕、PDF、DOCX、JPG、PNG 和 WebP。多份材料请分文件，混合成一段文字时请分次添加。文档识别可能有误，提交前请检查分类和正文。

## 固定反馈格式

新生成的面试评价按综合评价、专业能力、潜力素质、价值观、待核实事项五栏编辑。人工改写的栏位会保留，评分理由及证据修正更新其他自动栏目。主动重写或重新分析前请保留需用的文字。确认后「复制反馈正文」适用于 Moka 自由文本框。「复制完整报告」与导出 TXT 同时包含姓名、岗位、三项分数与结论。模板为本工具约定，未对接 Moka 接口。旧版已确认反馈保留原文。

## 核对与反馈

证据与评分页显示本次初始生成时的发言条数、DeepSeek 采用项数和回退原因。采用项数包含模型明确指出没有相关证据的考点，不表示答对题数。模型返回行号与连续短摘录，服务端核对发言人和逐字匹配后展示整行原文；AI 识别的发言人会另行标注。引用定位不保证解释正确，请核对上下文。模型超时、返回格式有误或额度用尽时会标明原因。旧报告可点击「核对记录并重新分析」查看原转录并再次生成，重跑前请另存需要保留的评分或反馈。

「分析与评分」按专业能力、潜力素质和价值观分组，相近的分工或指标主题合并显示，按原文行号去重。每条依据只显示一种状态：未覆盖、依据有限、有依据、有出入，展开可逐项核实、修正。点开「分析详情」查看来源、耗时和本地回退原因。允许修正判断。未覆盖的考点不表示候选人能力不足。历史评价供参考，不能代替本场证据。

评分区按需展示行为示例，所有分数初始留空。鼠标悬停、键盘聚焦或点选可查看对应标准，可展开五档对比。切换维度后回到先前的维度，已选分数和理由都会保留。按专业能力、潜力素质、价值观分别选择分数，1 至 5 分的行为描述是辅助建议，未经企业校准。不会将内部标准或答题比例换算成分数。选择评分或填写理由时，右侧最多展示两条「第二视角」提醒，仅做本地规则检查，不触发新请求、不改分；提示有误判、遗漏的可能。反馈检查提示责任范围、数字来源、个人贡献、价值观依据等问题，可能误报或漏报。修改并确认三项分数和结论后手动复制到 Moka。没有连接 Moka 账号或接口，也不管理招聘进度。

## 工作台与历史记录

工作台提供准备和评价两个入口。进入历史记录可组合搜索与状态筛选。常用岗位可整份导入，也可切换手动填写；岗位可单独保存考察重点（最多 20 项）和固定必问（最多 30 道，重复问法需合并）。查看单份档案时，简历与岗位要求可按需展开。反馈确认页将三项评分和结论放在草稿上方，检查提醒可逐条展开核对。确认后可复制或导出。

## 工作偏好

常规设置与匿名案例分别在两个标签页中。

- 支持简洁和详实两种草稿；浏览器可保存「是否使用 DeepSeek」的本地开关。可手动加入已获许可的匿名行为案例，供同岗位评分参考。当前未将人工修正自动应用到其他人的评分。
- 内部标准请用专门的本地评价标准 TXT 入口读取，刷新后需重新选择。请勿将保密材料混入岗位、简历、转录或其他输入框。常见标准标题的识别仅为辅助，不能保证拦截所有形式的内部材料。
- 历史记录可打开有提纲或面试内容的旧档案。记录及偏好保存在本地 PostgreSQL，由浏览器会话 Cookie 关联。请用同一浏览器会话演示。当前标签页中的草稿可在刷新后恢复，关闭标签页前请保存。此版本不支持多人实时协作或跨设备同步。

## 模型与数据

已配置密钥时默认启用 DeepSeek，会根据任务发送岗位要求、简历相关内容、主动提供的历史材料和面试记录。岗位库的 AI 智能填表会发送岗位原文。只用虚构材料，使用前移除个人和敏感信息。在工作偏好中关闭后可在本地出题和分析。等待时可浏览其他栏目，请保留标签页，刷新会中断前端等待。模型失败时请留意界面标明的实际分析模式。

## 可选代理

如果 Node 无法直连 DeepSeek，可在解压目录安装 npm install --no-save undici@6，在 PowerShell 中设置 $env:LENS_PROXY 为本机 HTTP 代理地址后执行 node --require ./proxy.cjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3211（需已构建并启动数据库）。仅用于 DeepSeek 官方请求。

## 测试及局限

- 可运行 `node tests/workflow.mjs` 检查仅凭笔记分析、混合材料与两种复制格式。运行 `npm test` 执行规则单测。服务运行时，另开终端执行 `node tests/cases.mjs` 验证接口，再执行 `npm run smoke` 使用本机 Edge 检查材料导入、提纲、评分、反馈草稿、候选人速览和页面布局。默认使用内置虚构材料和本地规则。`node tests/interview.mjs` 可在隔离会话验证岗位配置、固定必问、随手记、刷新恢复与仅笔记流程。
- 如需真实调用，请先配置密钥并重启，在新的 PowerShell 终端运行 `$env:LIVE_AI='1'` 再执行 `npm run smoke`（或 `node tests/recognition.mjs`），会产生接口费用。真实模型可能返回不同结果。测试验证流程和引用校验，不能证明评分准确度。
- 本地规则着重覆盖技术项目、个人职责和效果指标。每项提示需回到上下文核实，本原型不用于自动招聘决策。

## 设计备注

- 岗位整理、提纲生成和证据分析均使用非思考模式。分析详情显示模型请求耗时（含重试）与保存前服务端处理耗时。响应头 Server-Timing 提供模型耗时、调用次数和包含保存的服务端总耗时，不含浏览器渲染。旧记录不补算耗时。
- 候选人速览在一次模型请求中与六道问题一起生成；点击对照项可定位关联问题。简历未提及不代表不会，相关经历仍需面试核实。旧记录、离线模式或速览生成异常时使用本地摘录与关键词匹配，不自动补发请求。已移除问题投票与同岗历史推荐，保留换题、笔记与手动添加的匿名评分案例。
- 常用岗位支持独立保存考察重点与固定必问。默认目标共六道，固定必问优先，超过六道时全保留（最多 30 道）。历史面试沿用创建时的配置。逐题笔记仅作对应问题的间接记录，未记录不代表没有回答。
- 分析请求可返回与证据关联的补充提示，输入理由时仅做本地规则检查，不会触发新请求或改分。历史评价只作为出题线索，不作为当前回答。
- 自动识别发言人：点击生成评价后，系统在同一分析请求内尝试识别未标明角色的转录行。文件先在浏览器提取文字，CSV、TSV 作为逐行文本处理，不支持直接解码音视频。材料来源按文件和文本特征自动初判，普通笔记按二手材料处理。推断行需通过原文短句及行号核对，分析页标为「转录（AI 识别）」。片段匹配不能证明发言人身份，建议检查来源。不需要选择发言人。多人混在同一行、角色无法区分或无法提取文字时请调整原文。关闭模型时仅本地处理。

## 来源

产品依据为用户提供的 PRD 和作业说明。项目逻辑、页面与测试在本次开发中编写。第三方依赖及精确版本详见 package-lock.json。主要项目包括 [Next.js](https://nextjs.org)、[React](https://react.dev)、[Tailwind CSS](https://tailwindcss.com)、[Lucide](https://lucide.dev)、[Prisma](https://www.prisma.io)、[PostgreSQL](https://www.postgresql.org)、[Zod](https://zod.dev) 与 [Playwright](https://playwright.dev)。模型接口参见 [DeepSeek 官方文档](https://api-docs.deepseek.com/zh-cn/)。

简历读取依赖 [PDF.js](https://github.com/mozilla/pdf.js)、[fflate](https://github.com/101arrowz/fflate)、[Tesseract.js](https://github.com/naptha/tesseract.js) 和 @tesseract.js-data 的 chi_sim、eng 字库。
