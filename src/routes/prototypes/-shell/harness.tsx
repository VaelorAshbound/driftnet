// The prototype harness: the picker (PICKER.md's behaviour contract) and
// one variant at a time, full size. Switching re-mounts the variant so its
// entrance runs again; R replays without switching. DN-11's shell and
// DN-12's frame share it.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { VariantProps } from "./types"
import { FocusLayout, GlanceLayout, ListLayout, ProgressLayout } from "./stage"

const VARIANTS = [
  { name: "A List", Component: ListLayout },
  { name: "B Focus", Component: FocusLayout },
  { name: "C Progress", Component: ProgressLayout },
  { name: "D Glance", Component: GlanceLayout },
]

export function ShellPrototype({
  v,
  demo,
  theme,
  accent,
  onSelect,
}: VariantProps & {
  v: number
  onSelect: (v: number) => void
}) {
  const Variant = VARIANTS[v - 1]?.Component ?? ListLayout
  return (
    <Harness
      names={VARIANTS.map((variant) => variant.name)}
      v={v}
      onSelect={onSelect}
    >
      {(key) => <Variant key={key} demo={demo} theme={theme} accent={accent} />}
    </Harness>
  )
}

/** The picker and the stage. `children` renders the chosen variant with the
 *  key that re-mounts it. Every variant has a bottom tab bar or dock: the
 *  picker goes on top. */
export function Harness({
  names,
  v,
  onSelect,
  children,
}: {
  names: readonly string[]
  v: number
  onSelect: (v: number) => void
  children: (key: string) => ReactNode
}) {
  const current = v - 1
  const [replays, setReplays] = useState(0)
  const [ready, setReady] = useState(false)
  const picker = useRef<HTMLElement>(null)
  const highlight = useRef<HTMLSpanElement>(null)
  const count = names.length

  const select = (index: number) => {
    if (index < 0 || index >= count) return
    setReplays((replay) => replay + 1)
    onSelect(index + 1)
  }

  useLayoutEffect(() => {
    function move() {
      const items = picker.current?.querySelectorAll<HTMLElement>(
        ".proto-picker-item:not(.proto-picker-replay)"
      )
      const item = items?.[current]
      const mark = highlight.current
      if (!item || !mark) return
      mark.style.width = `${item.offsetWidth}px`
      mark.style.transform = `translateX(${item.offsetLeft}px)`
    }
    move()
    window.addEventListener("resize", move)
    return () => window.removeEventListener("resize", move)
  }, [current])

  // The slide is enabled only after first paint, so load doesn't animate.
  useEffect(() => {
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setReady(true))
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          target.isContentEditable)
      )
        return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const number = Number.parseInt(event.key, 10)
      if (number >= 1 && number <= count) {
        setReplays((replay) => replay + 1)
        onSelect(number)
      } else if (event.key === "ArrowRight") {
        setReplays((replay) => replay + 1)
        onSelect(((current + 1) % count) + 1)
      } else if (event.key === "ArrowLeft") {
        setReplays((replay) => replay + 1)
        onSelect(((current - 1 + count) % count) + 1)
      } else if (event.key === "r" || event.key === "R") {
        setReplays((replay) => replay + 1)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [current, count, onSelect])

  return (
    <>
      <div className="proto-stage">{children(`${current}-${replays}`)}</div>
      <nav
        ref={picker}
        className="proto-picker"
        aria-label="Prototype variants"
        data-position="top"
        data-ready={ready ? "" : undefined}
      >
        <span
          ref={highlight}
          className="proto-picker-highlight"
          aria-hidden="true"
        />
        {names.map((name, index) => (
          <button
            key={name}
            type="button"
            className="proto-picker-item"
            data-active={index === current ? "" : undefined}
            aria-current={index === current ? "true" : undefined}
            onClick={() => select(index)}
          >
            {name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          type="button"
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={() => setReplays((replay) => replay + 1)}
        >
          ↻
        </button>
      </nav>
    </>
  )
}
