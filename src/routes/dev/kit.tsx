import { createFileRoute, notFound, rootRouteId } from "@tanstack/react-router"
import { type ChangeEvent, type FormEvent, useState } from "react"
import { THEME_COLOR } from "#/lib/brand"
import { readTheme, setTheme, THEMES } from "#/lib/theme"
import { wallpaperDecoded } from "#/lib/wallpaper"
import { KIT_CODE, KitView } from "#/modules/foundation/ui/kit-view"

// DN-13: dev only. In a build beforeLoad answers 404 on the server and the
// root draws the 404 page, and the page's code is left out
// (e2e/built-worker.spec.ts). "data-only": the theme is read from this
// browser. The title is dev only too, or the 404 would carry it.
export const Route = createFileRoute("/dev/kit")({
  ssr: "data-only",
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV ? { meta: [{ title: "Kit · Driftnet" }] } : {},
  component: import.meta.env.DEV ? KitPage : () => null,
})

type CodeAnswer = { error?: string; accepted: boolean }

const NO_ANSWER = { accepted: false, attempt: 0 }

function answer(code: string): CodeAnswer {
  if (code.length < KIT_CODE.length)
    return {
      error: `Enter all ${KIT_CODE.length} digits.`,
      accepted: false,
    }
  if (code !== KIT_CODE)
    return {
      error: "That code didn't work. Codes change every 30 seconds.",
      accepted: false,
    }
  return { accepted: true }
}

function KitPage() {
  const [theme, setChosen] = useState(() => readTheme(window.localStorage))
  const [themeRefused, setThemeRefused] = useState(false)
  const [solid, setSolid] = useState(
    () => document.documentElement.dataset.surfaces === "solid"
  )
  const [code, setCode] = useState<CodeAnswer & { attempt: number }>(NO_ANSWER)

  const onTheme = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = THEMES.find((name) => name === event.target.value) ?? "system"
    const kept = setTheme(window, next, THEME_COLOR, () =>
      wallpaperDecoded(window)
    )
    setThemeRefused(!kept)
    if (kept) setChosen(next)
  }
  const onSolid = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked
    if (next) document.documentElement.dataset.surfaces = "solid"
    else delete document.documentElement.dataset.surfaces
    setSolid(next)
  }
  const onCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const field = event.currentTarget.elements.namedItem("code")
    if (!(field instanceof HTMLInputElement)) return
    const result = answer(field.value)
    setCode(({ attempt }) => ({ ...result, attempt: attempt + 1 }))
    if (!result.error) return
    field.focus()
    // A full field takes no more digits: selected, the next one replaces it.
    field.select()
  }

  return (
    <KitView
      theme={theme}
      onTheme={onTheme}
      themeRefused={themeRefused}
      solid={solid}
      onSolid={onSolid}
      codeError={code.error}
      codeAccepted={code.accepted}
      codeAttempt={code.attempt}
      onCode={onCode}
    />
  )
}
