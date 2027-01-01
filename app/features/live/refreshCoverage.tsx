import { RefreshCw } from "lucide-react"
export type RefreshState = { busy: boolean; message: string; run: () => void }
export function RefreshCoverage({ state, compact = false }: { state: RefreshState; compact?: boolean }) {
  return (
    <button
      type="button"
      className="refreshCoverage"
      title="AI 更新考察进度"
      aria-label="AI 更新考察进度"
      aria-busy={state.busy}
      disabled={state.busy}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        state.run()
      }}
    >
      <RefreshCw size={14} />
      {!compact && (state.busy ? "更新中" : "更新")}
    </button>
  )
}
