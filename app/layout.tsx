import "./shared/styles/tokens.css"
import "./shared/styles/global.css"
import "./shared/styles/workspace.css"
import "./features/dashboard/studio.css"
import "./features/analysis/review.css"
import "./features/preparation/brief.css"
import "./features/interview/records.css"
import "./features/live/live.css"
import "./shared/styles/controls.css"
import "./features/feedback/report.css"
import "./features/jobs/jobs.css"
export const metadata = {
  title: "Interview Lens · 面试洞察",
  description: "扫描简历、生成岗位问题、记录面试进展",
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="stylesheet" href="/motion.css" />
      </head>
      <body>{children}</body>
    </html>
  )
}
