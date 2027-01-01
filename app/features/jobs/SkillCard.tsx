import { useLayoutEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { BookOpenText, ScanSearch } from "lucide-react"

type Props = {
  id: string
  anchor: HTMLTextAreaElement
  name: string
  detail?: string
  quote: string
  dismiss: () => void
}

export function SkillCard({ id, anchor, name, detail, quote, dismiss }: Props) {
  const card = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = card.current
    if (!el) return
    const rect = anchor.getBoundingClientRect()
    const margin = 12
    const gap = 10
    const below = window.innerHeight - rect.bottom - margin - gap
    const above = rect.top - margin - gap
    const top = below < el.offsetHeight && above > below
    el.style.maxHeight = Math.max(0, top ? above : below) + "px"
    el.style.left =
      Math.max(
        margin,
        Math.min(
          rect.left + rect.width / 2 - el.offsetWidth / 2,
          window.innerWidth - el.offsetWidth - margin,
        ),
      ) + "px"
    el.style.top = (top ? rect.top - el.offsetHeight - gap : rect.bottom + gap) + "px"
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss()
    }
    window.addEventListener("keydown", escape)
    window.addEventListener("scroll", dismiss, true)
    window.addEventListener("resize", dismiss)
    return () => {
      window.removeEventListener("keydown", escape)
      window.removeEventListener("scroll", dismiss, true)
      window.removeEventListener("resize", dismiss)
    }
  }, [anchor, dismiss])
  return createPortal(
    <div ref={card} className="skillCard" id={id} role="tooltip">
      <strong>{name}</strong>
      {detail && (
        <>
          <div>
            <ScanSearch size={15} aria-hidden />
            考察内容
          </div>
          <p>{detail}</p>
        </>
      )}
      <div>
        <BookOpenText size={15} aria-hidden />
        {detail ? "岗位原文" : "岗位要求"}
      </div>
      <blockquote>{quote}</blockquote>
    </div>,
    document.body,
  )
}
