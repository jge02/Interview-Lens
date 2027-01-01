import { Crystal } from "../../shared/Crystal"
import { useMailbox, PendingMail, type Invitation } from "../mailbox/mail"

import { Data } from "../../../lib/domain"
import { useAnalyses } from "../analysis/analysisTasks"
import { FileText, Mic, ArrowUpRight } from "lucide-react"

type Props = {
  task: string
  analyses: Pick<ReturnType<typeof useAnalyses>, "mood">
  pending: ReturnType<typeof useMailbox>
  data: Data
  openInvitation: (item: Invitation) => void
  blocked: boolean
  go: (view: number) => void
  form: { docs: unknown[]; paste: string }
  recent: React.ReactNode
}
export function Dashboard({
  task,
  analyses,
  pending,
  data,
  openInvitation,
  blocked,
  go,
  form,
  recent,
}: Props) {
  return (
    <div className="startPage">
      <div className="welcome">
        <h1>面试工作台</h1>
        <Crystal
          place="home"
          invitations={pending.status.items.length}
          mood={task ? "thinking" : analyses.mood}
        />
      </div>
      <div className="launch">
        {["开始新面试", "分析已有面试"].map((x, i) => (
          <button key={x} onClick={() => go(4 + i)}>
            <span>{i ? <FileText /> : <Mic />}</span>
            <h2>{x}</h2>
            <p>{i ? "导入转录或 AI 总结，核对后分析" : "从简历和岗位生成提纲，开始面试"}</p>
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <PendingMail mail={pending} jobs={data.jobs} open={openInvitation} disabled={blocked} />
      {(form.docs.length > 0 || form.paste) && <p className="activity">已保留导入草稿，选择上方入口继续。</p>}
      {recent}
    </div>
  )
}
