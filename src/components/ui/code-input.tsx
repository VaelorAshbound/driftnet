import type * as React from "react"
import { cn } from "#/lib/utils"
import { Input } from "./input"

type KeyEvent = {
  data: string
  currentTarget: Pick<
    HTMLInputElement,
    "value" | "selectionStart" | "selectionEnd"
  >
  preventDefault: () => void
}

type PasteEvent = {
  clipboardData: Pick<DataTransfer, "getData">
  currentTarget: Pick<HTMLInputElement, "select">
}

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
function blockStrayKey(event: KeyEvent, length: number) {
  const { data: key, currentTarget: input } = event
  // Enter can arrive as a new line ("\r" in older Firefox): it sends the form.
  if (key.length !== 1 || /[\r\n]/.test(key)) return
  const full =
    input.value.length >= length && input.selectionStart === input.selectionEnd
  if (full || /\D/.test(key)) event.preventDefault()
}

/**
 * A pasted whole code replaces what is in the field, wherever the cursor is:
 * after a wrong code, the new one would otherwise be cut off or mixed in.
 */
function replaceWithPasted(event: PasteEvent, length: number) {
  const digits = event.clipboardData.getData("text").replace(/\D/g, "")
  if (digits.length === length) event.currentTarget.select()
}

/** What keeps a field to a code of `length` digits; `onChange` gets it clean. */
export function codeHandlers<E extends { currentTarget: { value: string } }>(
  length: number,
  onChange?: (event: E) => void
) {
  return {
    onBeforeInput: (event: KeyEvent) => blockStrayKey(event, length),
    onPaste: (event: PasteEvent) => replaceWithPasted(event, length),
    onChange: (event: E) => {
      keepDigits(event.currentTarget, length)
      onChange?.(event)
    },
  }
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
  "type" | "maxLength" | "pattern" | "onBeforeInput" | "onPaste"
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
        // Text at twice its size on a phone: all of it stays in sight.
        "max-[16rem]:px-1 max-[16rem]:tracking-[0.05em]",
        className
      )}
      {...codeHandlers(length, onChange)}
      {...props}
    />
  )
}

export { CodeInput }
