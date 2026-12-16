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

/**
 * Blocks a typed key that has no place in the code: not a digit, or one more
 * in a full field, where it would push out the last digit. A key that
 * replaces a selected digit is fine, and so is a paste, which keepDigits
 * cleans.
 */
export function blockStrayKey(
  event: {
    data: string
    currentTarget: Pick<
      HTMLInputElement,
      "value" | "selectionStart" | "selectionEnd"
    >
    preventDefault: () => void
  },
  length: number
) {
  const { data: key, currentTarget: input } = event
  // Safari and Chrome can send Enter as a new line: it sends the form.
  if (key.length !== 1 || key === "\n") return
  const full =
    input.value.length >= length && input.selectionStart === input.selectionEnd
  if (full || /\D/.test(key)) event.preventDefault()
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
}: Omit<
  React.ComponentProps<"input">,
  "type" | "maxLength" | "pattern" | "onBeforeInput"
> & { length?: number }) {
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
      onBeforeInput={(event) => blockStrayKey(event, length)}
      onChange={(event) => {
        keepDigits(event.currentTarget, length)
        onChange?.(event)
      }}
      {...props}
    />
  )
}

export { CodeInput }
