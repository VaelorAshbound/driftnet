// DN-11 prototype harness: the picker (PICKER.md's behaviour contract) and
// one variant at a time, full size. Switching re-mounts the variant so its
// entrance runs again; R replays without switching.
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { Accent, VariantProps } from "./types"
import { TypeA, TypeB, TypeC, TypeD } from "./stage"

const VARIANTS = [
  { name: "A Hanken", Component: TypeA },
  { name: "B Atkinson", Component: TypeB },
  { name: "C Sora", Component: TypeC },
  { name: "D Serif", Component: TypeD },
]

// A second, independent choice (step 2): the accent colour. Its own row of
// dots under the picker; the keys stay with the picker.
const ACCENTS: { id: Accent; name: string }[] = [
  { id: 1, name: "Deep violet by day" },
  { id: 2, name: "Pale pearl by day" },
  { id: 3, name: "Pearl sheen by day" },
  { id: 4, name: "Dusty plum by day" },
]

export function ShellPrototype({
  v,
  demo,
  theme,
  accent,
  onSelect,
  onAccent,
}: VariantProps & {
  v: number
  onSelect: (v: number) => void
  onAccent: (accent: Accent) => void
}) {
  const current = v - 1
  const [replays, setReplays] = useState(0)
  const [ready, setReady] = useState(false)
  const picker = useRef<HTMLElement>(null)
  const highlight = useRef<HTMLSpanElement>(null)

  const select = (index: number) => {
    if (index < 0 || index >= VARIANTS.length) return
    setReplays((count) => count + 1)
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
      const count = VARIANTS.length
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
  }, [current, onSelect])

  const Variant = VARIANTS[current]?.Component ?? TypeA

  return (
    <>
      <div className="proto-stage">
        <Variant
          key={`${current}-${replays}`}
          demo={demo}
          theme={theme}
          accent={accent}
        />
      </div>
      {/* Every variant has a bottom tab bar: the picker goes on top. */}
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
        {VARIANTS.map((variant, index) => (
          <button
            key={variant.name}
            type="button"
            className="proto-picker-item"
            data-active={index === current ? "" : undefined}
            aria-current={index === current ? "true" : undefined}
            onClick={() => select(index)}
          >
            {variant.name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          type="button"
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={() => setReplays((count) => count + 1)}
        >
          ↻
        </button>
      </nav>
      <fieldset className="proto-accents">
        <legend className="s-vh">Accent colour</legend>
        {ACCENTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`proto-accent accent-${item.id}`}
            aria-label={`Accent ${item.id}: ${item.name}`}
            aria-pressed={item.id === accent}
            onClick={() => onAccent(item.id)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </fieldset>
    </>
  )
}
