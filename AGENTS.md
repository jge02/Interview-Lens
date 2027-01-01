# Interview Lens 开发约定

## 先定位，再修改

1. 从 [README.md](README.md) 找到界面对应的 M01–M20，在 [README.AI.md](README.AI.md) 查入口、数据流和验收场景。以当前代码为准。
2. 查看工作区改动，保留用户未提交的工作。只修改当前任务涉及的模块，避免顺带搬目录、批量改名或全库格式化。
3. 改动用户可见行为或模块路径时同步两份 README，保留模块编号。交付说明写清改了什么、如何验证、哪些未验证。

## 前端组织

- 页面入口 [app/page.tsx](app/page.tsx) 负责导航、跨页草稿和后台分析任务的挂载。工作区读写、版本号与请求队列归 [useWorkspace](app/useWorkspace.ts)。避免把它们移入切页时会卸载的组件。
- 在 [app/features](app/features/) 按功能定位。工作台、历史、岗位、邮箱、设置分别在 `dashboard`、`history`、`jobs`、`mailbox`、`settings`。面试准备、实时、评分、反馈分别在 `preparation`、`live`、`analysis`、`feedback`。跨步骤状态和保存由 [useInterview](app/features/interview/useInterview.ts) 负责。
- 主窗口与浮窗共享 [useLive](app/features/live/useLive.ts) 的录音、选中回答、追问与进度状态。只改布局时优先改展示组件，不额外创建录音会话或快捷键订阅。
- 通用组件放 `app/shared/`，复用 [Button](app/shared/Button.tsx)。样式变量见 [tokens.css](app/shared/styles/tokens.css)，现有全局和模块样式按 [layout.tsx](app/layout.tsx) 顺序加载。纯业务规则放 `lib` 对应目录，Electron 窗口和系统集成放 `desktop`。
- 优先复用已有组件。新代码使用有含义的变量、事件和状态名，如 savedJob、setSavedJob。文件超过约 300 行时检查职责，按独立行为拆分，避免机械拆分或只用一次的抽象。
- 状态尽量靠近使用处。多个组件确实需要共享时再提到共同父级或按职责划分的 Provider。避免重复存储派生状态。高频音量、指针位置沿用 Ref 和 CSS 变量，避免牵动整页渲染。
- 有条件时使用 vercel-composition-patterns 处理组件拆分与组合，vercel-react-best-practices 检查异步、订阅及渲染开销，web-design-guidelines 审核可访问性和交互。只采纳适合本地桌面架构的建议，缺少技能时按本文继续。
- 新组件优先使用同目录 CSS Modules。修改现有样式时沿用所在模块约定，复用颜色和间距变量，限定选择器范围。保留键盘操作、可见焦点、表单标签和文字状态提示。
- 动效遵循 app/shared/motion.tsx 与 public/motion.css。验证标准、轻量、关闭及系统减少动态效果。共享功能同时验证主窗口和独立悬浮窗，注意后者拥有独立 document。

## 桌面行为与隐私

- 保留本机工作区隔离、IPC 来源检查、凭据加密和只读邮件处理。禁止把密钥、真实简历、转录、内部标准或数据库写入日志、测试样例、文档或公开提交。测试使用虚构数据和隔离目录。
- 改实时面试时保持手动触发追问，核对录音结束与转写收尾。改分析时验证后台切页、完成提醒和人工评分保留。改邮箱时验证去重及确认后才出题。
- 发布前检查目标仓库、分支与待推送的完整历史。本地使用版与脱敏公开版分开维护，禁止把本地私有提交合并到公开分支。未经要求不发布、不重新打包。

## 改动后验证

- 在项目根目录运行 `npm run check`，依次检查 ESLint、TypeScript 和单元测试。关注本次新增的警告，尤其是 Hook 依赖。不要通过全局禁用规则来消除提示。
- ESLint 检查逻辑问题，Prettier 管排版。新文件用 `npm run format -- 文件路径` 格式化，用 `npm run format:check -- 文件路径` 核对。已有文件的小改动保持局部风格，避免无关格式差异。
- 改 Electron、快捷键、悬浮窗或跨页流程时参考 README.AI.md 的 L5，按影响范围选择隔离测试。日常开发用 `npm run dev`，测试不要覆盖用户数据。
