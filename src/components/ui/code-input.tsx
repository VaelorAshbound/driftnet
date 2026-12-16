import type * as React from "react"
import { cn } from "#/lib/utils"
import { Input } from "./input"

/**
 * Leaves the first `length` digits in a field. A clean value isn't set
 * again: that would move the cursor to the end.
 */
export function keepDigits(input: { value: string }, length: number) {
  const digits = input.value.replace(/\D/g, "").slice(0, length)
  if (input.value !== digits) input.value = digits
}

// DN-13 T6, ours: the sign-in code (screens.md, two-factor) as one field,
// not shadcn's Input OTP. Its library writes style attributes into the
// server HTML, which the CSP blocks, so its real input would lose its
// place. One field also takes a pasted code and the phone's one-time-code
// autofill, and reads as one thing to a screen reader. Digits in the title
// type, spaced, on the number pad. It keeps digits only, then the first
// `length`, so "204 816" pastes whole: maxLength would cut it to "204 81"
// first. Not for backup codes, which have letters.
function CodeInput({
  className,
  length = 6,
  onChange,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "maxLength" | "pattern"> & {
  length?: number
}) {
  return (
    <Input
      data-slot="code-input"
      type="text"
      autoComplete="one-time-code"
      inputMode="numeric"
      spellCheck={false}
      className={cn(
        "py-0 text-center text-title tracking-[0.3em] tabular-nums",
        className
      )}
      onChange={(event) => {
        keepDigits(event.currentTarget, length)
        onChange?.(event)
      }}
      {...props}
    />
  )
}

export { CodeInput }
