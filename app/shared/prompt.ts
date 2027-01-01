type PromptOptions = {
  title: string
  message: string
  action?: string
  destructive?: boolean
}

// The document owns the modal so navigation guards can await it outside React.
export function promptUser({ title, message, action, destructive }: PromptOptions): Promise<boolean> {
  if (document.querySelector(".lensPrompt[open]")) return Promise.resolve(false)
  const dialog = document.createElement("dialog")
  dialog.className = "lensDialog lensPrompt"
  dialog.setAttribute("aria-labelledby", "promptTitle")
  dialog.setAttribute("aria-describedby", "promptMessage")
  const heading = document.createElement("h2")
  heading.id = "promptTitle"
  heading.textContent = title
  const body = document.createElement("p")
  body.id = "promptMessage"
  body.textContent = message
  const buttons = document.createElement("div")
  buttons.className = "buttons"
  function add(label: string, variant: string, result: string) {
    const control = document.createElement("button")
    control.type = "button"
    control.className = variant
    control.textContent = label
    control.onclick = () => dialog.close(result)
    buttons.append(control)
  }
  if (action) add("取消", "btn", "cancel")
  add(action ?? "知道了", destructive ? "btn danger" : "btn primary", "accept")
  dialog.append(heading, body, buttons)
  document.body.append(dialog)
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => {
        dialog.remove()
        resolve(dialog.returnValue === "accept")
      },
      { once: true },
    )
    dialog.showModal()
  })
}
