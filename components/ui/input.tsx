import * as React from "react"
import { cn } from "cn"

const INPUT_CLS =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1 shadow-xs text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  // Controlled number inputs get a text buffer so a default/standalone 0 can be
  // cleared and typed naturally (no "stuck 0"). Everything else is unchanged.
  if (type === "number" && props.value !== undefined && props.onChange) {
    return <NumberInput className={className} {...props} />
  }
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(INPUT_CLS, className)}
      {...props}
    />
  )
}

function NumberInput({
  className,
  value,
  onChange,
  ...props
}: React.ComponentProps<"input">) {
  // Empty when the value is blank, null or 0 — so there's never a trapped 0.
  const toText = (v: React.ComponentProps<"input">["value"]) =>
    v == null || v === "" || Number(v) === 0 ? "" : String(v)

  const [text, setText] = React.useState(() => toText(value))
  const [lastExternal, setLastExternal] = React.useState(value)

  // Resync from the controlled value when it changes from the outside (form
  // reset, computed value) — adjusting state during render (React-recommended,
  // no effect). The numeric-equality check leaves an in-progress edit (e.g.
  // the user's own typing, or an intermediate "10.") untouched.
  if (value !== lastExternal) {
    setLastExternal(value)
    if (Number(text || 0) !== Number(value ?? 0)) setText(toText(value))
  }

  return (
    <input
      {...props}
      type="number"
      data-slot="input"
      className={cn(INPUT_CLS, className)}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange?.(e)
      }}
    />
  )
}

export { Input }
