// What the forms of the sign-in page and of the passkeys' page share.

/** A form's `onSubmit`: ours to send, never the browser's. */
export const sendForm =
  (send: (typed: FormData) => Promise<void>) =>
  (event: { preventDefault(): void; currentTarget: HTMLFormElement }) => {
    event.preventDefault()
    void send(new FormData(event.currentTarget))
  }

/** What is typed so far in the form this button is part of. */
export function formOf(button: EventTarget): FormData {
  const { form } = button as Partial<HTMLButtonElement>
  return form ? new FormData(form) : new FormData()
}

type Selectable = { focus(): void; select?(): void }

/** What is in the field is selected: typing takes its place. */
export function focusField(
  focus: { field: string } | null,
  page: { getElementById(id: string): Selectable | null }
) {
  const field = focus && page.getElementById(focus.field)
  field?.focus()
  field?.select?.()
}
