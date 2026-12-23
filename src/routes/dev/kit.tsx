import { createFileRoute, notFound, rootRouteId } from "@tanstack/react-router"
import { type ChangeEvent, type FormEvent, useEffect, useState } from "react"
import { THEME_COLOR } from "#/lib/brand"
import { chosenTheme, setTheme, THEMES } from "#/lib/theme"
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

/** What is wrong with the code, if anything. */
function codeProblem(code: string) {
  if (code.length < KIT_CODE.length)
    return `Enter all ${KIT_CODE.length} digits.`
  if (code !== KIT_CODE)
    return "That code didn't work. Codes change every 30 seconds."
  return undefined
}

let removals = 0

/**
 * A toast for each offer removed: one id for all would change no words the
 * second time, and a screen reader would say nothing.
 */
async function removeOffer() {
  // Not at the top: the import alone puts the toasts' 14 kB in this route.
  const { toast } = await import("#/components/ui/toast")
  removals += 1
  // e2e/built-worker.spec.ts looks for this name in the build.
  const id = `kit-offer-removed-${removals}`
  toast.add({
    id,
    title: "Offer removed.",
    actionProps: { children: "Undo", onClick: () => toast.close(id) },
  })
}

function KitPage() {
  const [theme, setChosen] = useState(() => chosenTheme(window))
  const [themeRefused, setThemeRefused] = useState(false)
  const [solid, setSolid] = useState(
    () => document.documentElement.dataset.surfaces === "solid"
  )
  const [codeError, setCodeError] = useState<string>()
  const [codeAttempt, setCodeAttempt] = useState(0)
  const [leadsLoading, setLeadsLoading] = useState(false)
  const [leadsStatus, setLeadsStatus] = useState("")

  // The leads "load" for 800ms; the timer goes if the page does.
  useEffect(() => {
    if (!leadsLoading) return
    const done = setTimeout(() => {
      setLeadsLoading(false)
      setLeadsStatus("Leads loaded.")
    }, 800)
    return () => clearTimeout(done)
  }, [leadsLoading])

  const onTheme = (event: ChangeEvent<HTMLInputElement>) => {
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
    const problem = codeProblem(field.value)
    setCodeError(problem)
    setCodeAttempt((attempt) => attempt + 1)
    if (!problem) return
    // select() focuses too in Chrome, but browsers don't have to.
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
      codeError={codeError}
      codeAccepted={codeAttempt > 0 && !codeError}
      codeAttempt={codeAttempt}
      onCode={onCode}
      leadsLoading={leadsLoading}
      leadsStatus={leadsStatus}
      onLoadLeads={() => {
        setLeadsLoading(true)
        setLeadsStatus("Loading leads")
      }}
      onRemoveOffer={() => void removeOffer()}
    />
  )
}
