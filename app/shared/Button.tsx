import type { ComponentProps } from "react"

type Props = ComponentProps<"button"> & { variant?: "default" | "primary" }

export function Button({ variant = "default", className, ...props }: Props) {
  return (
    <button
      {...props}
      className={["btn", variant === "primary" && "primary", className].filter(Boolean).join(" ")}
    />
  )
}
