import { Trash2 } from "lucide-react"
import { useState } from "react"
import { promptUser } from "./prompt"

type Props = {
  label: string
  action: string
  message: string
  disabled?: boolean
  reason?: string
  onDelete: () => Promise<void>
}

export function DeleteButton({ label, action, message, disabled, reason, onDelete }: Props) {
  const [pending, setPending] = useState(false)
  async function confirm() {
    if (pending || disabled) return
    setPending(true)
    try {
      if (await promptUser({ title: action + "？", message, action, destructive: true })) await onDelete()
    } finally {
      setPending(false)
    }
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={reason || action}
      disabled={disabled || pending}
      onClick={confirm}
      className="deleteItem"
    >
      <Trash2 size={17} aria-hidden="true" />
    </button>
  )
}
