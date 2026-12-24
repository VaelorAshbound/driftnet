import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { Input } from "#/components/ui/input"

/** A password, hidden until you want to see it, and again while it is on its
 *  way. `of`: which one, for the button's name. */
export function PasswordInput({
  busy,
  of = "password",
  ...props
}: {
  id: string
  name: string
  autoComplete: "current-password" | "new-password"
  busy: boolean
  of?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string | undefined
}) {
  const [wanted, setWanted] = useState(false)
  const shown = wanted && !busy
  return (
    <div className="relative">
      <Input
        {...props}
        type={shown ? "text" : "password"}
        autoCapitalize="none"
        spellCheck={false}
        className="pr-14 [&::-ms-reveal]:hidden"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Show ${of}`}
        aria-pressed={shown}
        onClick={() => setWanted(!shown)}
        className="absolute top-0.5 right-0.5"
      >
        {shown ? <EyeSlashIcon /> : <EyeIcon />}
      </Button>
    </div>
  )
}
