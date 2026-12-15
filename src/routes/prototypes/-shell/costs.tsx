// DN-12 run 4: the Costs parts every variant uses: the cap meter, spend by
// service and by AI task, what the money bought, the cap form and the
// month-to-date chart (spend.summary and spend.setCap, C4). Charts follow
// the dataviz skill: one hue, thin marks, the cap as a dashed reference line
// named with its number, a table view, values in text inks.
import { useEffect, useId, useRef, useState, type PointerEvent } from "react"
import { Card, Field, Note, SAVE_MS } from "./account-ui"
import {
  DECEMBER,
  NEAR,
  NOVEMBER,
  NO_CAP,
  REACHED,
  THEIR_CAP,
  TODAY,
  dollars,
  money,
  type Month,
} from "./engine-data"
import { Act } from "./jobs"

export type CostsState =
  | "ready"
  | "loading"
  | "nocap"
  | "near"
  | "reached"
  | "cap"
  | "below"
  | "conflict"
  | "lastmonth"
  | "offline"
  | "error"

function monthFor(state: CostsState): Month {
  if (state === "nocap") return NO_CAP
  if (state === "near") return NEAR
  if (state === "reached") return REACHED
  return DECEMBER
}

export type Spend = ReturnType<typeof useSpend>

export function useSpend(state: CostsState, offline: boolean) {
  const [current, setCurrent] = useState(() => monthFor(state))
  const [monthId, setMonthId] = useState(
    state === "lastmonth" ? NOVEMBER.id : current.id
  )
  const month = monthId === NOVEMBER.id ? NOVEMBER : current
  const [editing, setEditing] = useState(state === "cap" || state === "below")
  const [draft, setDraft] = useState(state === "below" ? "20" : "")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState("")
  const [conflict, setConflict] = useState<number | null>(null)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (!saving) return
    const timer = setTimeout(() => {
      setSaving(false)
      const cents = parseCap(draft)
      if (state === "conflict" && tries === 1) {
        setConflict(THEIR_CAP)
        return
      }
      if (cents === null) return
      setCurrent((value) => ({ ...value, capCents: cents }))
      setEditing(false)
      setConflict(null)
      setSaved(`Cap saved: ${dollars(cents)} a month.`)
    }, SAVE_MS)
    return () => clearTimeout(timer)
  }, [saving, draft, state, tries])

  const open = () => {
    if (offline) return
    setDraft(current.capCents ? String(current.capCents / 100) : "")
    setError("")
    setSaved("")
    setEditing(true)
  }
  const save = () => {
    if (offline) return
    const cents = parseCap(draft)
    if (cents === null) {
      setError("Enter an amount in dollars, like 60.")
      return
    }
    if (cents > 100000) {
      setError("Up to $1,000 a month.")
      return
    }
    setError("")
    setTries((count) => count + 1)
    setSaving(true)
  }
  const takeTheirs = () => {
    if (conflict === null) return
    setCurrent((value) => ({ ...value, capCents: conflict }))
    setConflict(null)
    setEditing(false)
    setSaved(`Cap saved: ${dollars(conflict)} a month.`)
  }
  return {
    month,
    monthId,
    setMonthId,
    editing,
    draft,
    setDraft,
    error,
    saving,
    saved,
    conflict,
    open,
    close: () => {
      setEditing(false)
      setConflict(null)
      setError("")
    },
    save,
    takeTheirs,
  }
}

function parseCap(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

/** Which month: this one, or a past one (read-only). */
export function MonthPick({ spend }: { spend: Spend }) {
  const id = useId()
  return (
    <div className="e-filters">
      <label className="a-label" htmlFor={id}>
        Month
      </label>
      <select
        id={id}
        className="e-select"
        value={spend.monthId}
        onChange={(event) => spend.setMonthId(event.target.value)}
      >
        <option value={DECEMBER.id}>{DECEMBER.label}</option>
        <option value={NOVEMBER.id}>{NOVEMBER.label}</option>
      </select>
    </div>
  )
}

function share(part: number, whole: number) {
  if (whole <= 0) return 0
  return Math.min(100, (part / whole) * 100)
}

/** Spent, held and left, against the cap: a meter and the numbers. */
export function CapCard({
  spend,
  offline,
  title = "This month",
  showForecast = false,
}: {
  spend: Spend
  offline: boolean
  title?: string
  /** The pace line, where no chart says it already. */
  showForecast?: boolean
}) {
  const { month } = spend
  if (month.capCents === 0 && month.current)
    return <NoCapCard spend={spend} offline={offline} />
  const used = share(month.spentCents, month.capCents)
  const held = share(month.heldCents, month.capCents)
  const left = Math.max(0, month.capCents - month.spentCents - month.heldCents)
  const level = used >= 100 ? "reached" : used >= 80 ? "near" : "calm"
  return (
    <Card id="e-cap" title={month.current ? title : month.label}>
      <p className="e-hero">
        <span className="e-hero-num">{money(month.spentCents)}</span>
        <span className="t-body"> of {dollars(month.capCents)}</span>
      </p>
      <svg
        className="e-meter"
        data-level={level}
        aria-hidden="true"
        width="100%"
        height="12"
      >
        <rect
          className="e-meter-track"
          x="0"
          y="0"
          width="100%"
          height="12"
          rx="6"
        />
        {held > 0 ? (
          <rect
            className="e-meter-held"
            x="0"
            y="0"
            width={`${Math.min(100, used + held)}%`}
            height="12"
            rx="6"
          />
        ) : null}
        <rect
          className="e-meter-fill"
          x="0"
          y="0"
          width={`${used}%`}
          height="12"
          rx="6"
        />
      </svg>
      <dl className="e-split">
        <div>
          <dt className="t-meta">Spent</dt>
          <dd className="e-num">{money(month.spentCents)}</dd>
        </div>
        {month.current ? (
          <div>
            <dt className="t-meta">Held</dt>
            <dd className="e-num">{money(month.heldCents)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="t-meta">{month.current ? "Left" : "Cap then"}</dt>
          <dd className="e-num">
            {month.current ? money(left) : dollars(month.capCents)}
          </dd>
        </div>
      </dl>
      {showForecast && month.current ? (
        <p className="t-body">{forecast(month)}</p>
      ) : null}
      {month.current && month.heldCents > 0 ? (
        <p className="t-meta">
          Held while 2 AI calls finish. Unused money comes back.
        </p>
      ) : null}
      {month.current && month.unknownCents > 0 ? (
        <p className="t-meta">
          {money(month.unknownCents)} of the spent amount waits for
          OpenRouter&rsquo;s numbers (checked every night).
        </p>
      ) : null}
      {level === "near" && month.current ? (
        <Note icon="failed" tone="warn">
          {Math.round(used)}% of the cap is used. At {dollars(month.capCents)},
          AI drafts and audits pause until 1 January. You got one notification
          at 80%.
        </Note>
      ) : null}
      {level === "reached" && month.current ? (
        <Note icon="failed" tone="warn">
          AI paused today at 13:40 until 1 January. Paused: drafts, reply
          sorting and the AI checks in audits. Still running: sending approved
          emails, checking replies and job boards, and the speed and
          accessibility checks.
        </Note>
      ) : null}
      {month.current ? (
        <CapForm spend={spend} offline={offline} raise={level === "reached"} />
      ) : null}
    </Card>
  )
}

/** No cap: the fallback is $0, so AI is off. The most important empty state. */
function NoCapCard({ spend, offline }: { spend: Spend; offline: boolean }) {
  return (
    <Card id="e-cap" title="No monthly cap" className="e-nocap">
      <p className="t-body">
        AI drafts and audits are off until you set one. Without a cap the limit
        is $0, so nothing can spend by surprise.
      </p>
      <CapForm spend={spend} offline={offline} first />
    </Card>
  )
}

function CapForm({
  spend,
  offline,
  first = false,
  raise = false,
}: {
  spend: Spend
  offline: boolean
  first?: boolean
  raise?: boolean
}) {
  const { month } = spend
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (spend.editing) input.current?.focus({ preventScroll: true })
  }, [spend.editing])
  if (!spend.editing)
    return (
      <div className="e-acts">
        <Act
          off={offline}
          className={first || raise ? "s-btn s-btn-main" : "s-btn s-btn-quiet"}
          onClick={spend.open}
        >
          {first ? "Set a cap" : raise ? "Raise the cap" : "Change the cap"}
        </Act>
        <output className="t-meta a-saved-line">{spend.saved}</output>
      </div>
    )
  const cents = parseCap(spend.draft)
  const below = cents !== null && cents < month.spentCents
  return (
    <form
      className="a-form e-capform"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        spend.save()
      }}
    >
      <Field
        label="Monthly cap, in dollars"
        error={spend.error || undefined}
        hint="AI stops when this month's spend reaches it. Other services are counted, not stopped."
      >
        {(props) => (
          <span className="e-money">
            <span aria-hidden="true">$</span>
            <input
              {...props}
              ref={input}
              inputMode="decimal"
              autoComplete="off"
              value={spend.draft}
              onChange={(event) => spend.setDraft(event.target.value)}
            />
          </span>
        )}
      </Field>
      {below ? (
        <Note icon="failed" tone="warn">
          {money(month.spentCents)} is already spent this month, so AI pauses as
          soon as you save.
        </Note>
      ) : null}
      {spend.conflict !== null ? (
        <div className="a-conflict">
          <Note icon="failed" tone="warn">
            The cap changed on another device: {dollars(spend.conflict)}.
          </Note>
          <div className="e-acts">
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={spend.takeTheirs}
            >
              Use theirs ({dollars(spend.conflict)})
            </button>
            <button type="submit" className="s-btn s-btn-main">
              Keep mine ({spend.draft ? `$${spend.draft}` : "empty"})
            </button>
          </div>
        </div>
      ) : (
        <div className="e-acts">
          <button
            type="submit"
            className="s-btn s-btn-main"
            aria-disabled={spend.saving ? true : undefined}
          >
            {spend.saving ? "Saving…" : "Save cap"}
          </button>
          <button
            type="button"
            className="s-btn s-btn-quiet"
            onClick={spend.close}
          >
            Cancel
          </button>
        </div>
      )}
    </form>
  )
}

/** Spend by service: one bar per service, largest first, one hue. */
export function ByService({ month }: { month: Month }) {
  const top = Math.max(1, ...month.services.map((service) => service.cents))
  const sorted = [...month.services].sort((a, b) => b.cents - a.cents)
  return (
    <Card id="e-services" title="By service">
      <ul className="e-bars">
        {sorted.map((service) => (
          <li key={service.id} className="e-bar">
            <span className="e-bar-name">{service.name}</span>
            <span className="e-num e-bar-value">{money(service.cents)}</span>
            <svg
              className="e-bar-svg"
              aria-hidden="true"
              width="100%"
              height="8"
            >
              <rect
                className="e-meter-track"
                x="0"
                y="0"
                width="100%"
                height="8"
                rx="4"
              />
              {service.cents > 0 ? (
                <rect
                  className="e-bar-fill"
                  x="0"
                  y="0"
                  width={`${Math.max(2, (service.cents / top) * 100)}%`}
                  height="8"
                  rx="4"
                />
              ) : null}
            </svg>
          </li>
        ))}
      </ul>
      <p className="t-meta">
        The cap stops AI only. The others are counted here and never stopped.
      </p>
    </Card>
  )
}

/** Spend by AI task: calls, total, each. */
export function ByTask({ month }: { month: Month }) {
  const tasks = [...month.tasks].sort((a, b) => b.cents - a.cents)
  return (
    <Card id="e-tasks" title="By AI task">
      <div className="e-table-wrap">
        <table className="e-table">
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">Calls</th>
              <th scope="col">Total</th>
              <th scope="col">Each</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <th scope="row">{task.name}</th>
                <td>{task.calls}</td>
                <td>{money(task.cents)}</td>
                <td>
                  {task.calls
                    ? money(Math.round(task.cents / task.calls))
                    : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function auditCents(month: Month) {
  return month.tasks
    .filter((task) => task.id.startsWith("audit."))
    .reduce((sum, task) => sum + task.cents, 0)
}
function draftCents(month: Month) {
  return (
    month.tasks.find((task) => task.id === "outreach.draft-first-email")
      ?.cents ?? 0
  )
}

/** What the money bought: the "is it worth it?" line. */
export function PerResult({ month }: { month: Month }) {
  return (
    <Card id="e-worth" title="What it bought">
      {month.audited === 0 ? (
        <p className="t-body">
          No AI results this month: AI is off until a cap is set.
        </p>
      ) : (
        <ul className="e-worth">
          <li>
            <span className="e-num e-worth-num">{month.audited}</span>
            <span className="t-body">
              sites audited,{" "}
              {money(Math.round(auditCents(month) / month.audited))} each
            </span>
          </li>
          <li>
            <span className="e-num e-worth-num">{month.drafted}</span>
            <span className="t-body">
              first emails drafted,{" "}
              {money(Math.round(draftCents(month) / month.drafted))} each
            </span>
          </li>
        </ul>
      )}
    </Card>
  )
}

/** At this pace, where the month ends. */
export function forecast(month: Month): string {
  if (!month.current || month.capCents === 0) return ""
  const perDay = month.spentCents / TODAY
  const end = Math.round(perDay * month.length)
  if (month.spentCents >= month.capCents)
    return "The cap is reached. AI starts again on 1 January."
  if (end <= month.capCents)
    return `At this pace: about ${dollars(Math.round(end / 100) * 100)} by 31 December, under the ${dollars(month.capCents)} cap.`
  const day = Math.ceil(month.capCents / perDay)
  return `At this pace the cap is reached around ${day} December. AI would pause then.`
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

const H = 200
const PAD = { top: 28, right: 12, bottom: 28, left: 44 }

function niceStep(max: number) {
  for (const step of [500, 1000, 2000, 2500, 5000, 10000])
    if (max / step <= 4) return step
  return 20000
}

/** Spend so far this month, a forecast to month end, and the cap. */
export function SpendChart({ month }: { month: Month }) {
  const { ref, width } = useWidth()
  const [day, setDay] = useState<number | null>(null)
  const id = useId()
  const totals: number[] = []
  for (const amount of month.days) totals.push((totals.at(-1) ?? 0) + amount)
  const spent = totals.at(-1) ?? 0
  const capped = spent >= month.capCents
  const perDay = spent / month.days.length
  const endForecast = capped ? spent : Math.round(perDay * month.length)
  const top = Math.max(month.capCents, endForecast, 1) * 1.12
  const step = niceStep(top)
  const yMax = Math.ceil(top / step) * step
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = H - PAD.top - PAD.bottom
  const x = (d: number) => PAD.left + ((d - 1) / (month.length - 1)) * plotW
  const y = (cents: number) => PAD.top + plotH - (cents / yMax) * plotH
  const ticks: number[] = []
  for (let value = 0; value <= yMax; value += step) ticks.push(value)
  const line = totals
    .map(
      (value, index) => `${index === 0 ? "M" : "L"}${x(index + 1)},${y(value)}`
    )
    .join(" ")
  const area = `${line} L${x(totals.length)},${y(0)} L${x(1)},${y(0)} Z`
  const last = totals.length
  const sel = day ?? null
  const selValue =
    sel === null
      ? 0
      : sel <= last
        ? (totals[sel - 1] ?? 0)
        : Math.round(spent + perDay * (sel - last))
  const pick = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    const d = Math.round(ratio * (month.length - 1)) + 1
    setDay(Math.min(capped ? last : month.length, Math.max(1, d)))
  }
  const dayText = (d: number) => {
    const value =
      d <= last ? (totals[d - 1] ?? 0) : Math.round(spent + perDay * (d - last))
    return `${d} December: ${money(value)}${d > last ? ", forecast" : " so far"}`
  }
  const tipW = 132
  const tipX =
    sel === null
      ? 0
      : Math.min(
          Math.max(x(sel) - tipW / 2, PAD.left),
          width - PAD.right - tipW
        )
  return (
    <Card id="e-chart" title="Spend so far">
      <p className="t-body">{forecast(month)}</p>
      <div className="e-chart" ref={ref}>
        {width > 0 ? (
          <svg
            width={width}
            height={H}
            role="img"
            aria-label={`Spend so far this month. ${dayText(last)}. ${forecast(month)}`}
          >
            {ticks.map((value) => (
              <g key={value}>
                <line
                  className="e-grid"
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(value)}
                  y2={y(value)}
                />
                <text
                  className="e-axis"
                  x={PAD.left - 8}
                  y={y(value) + 4}
                  textAnchor="end"
                >
                  {dollars(value)}
                </text>
              </g>
            ))}
            {[1, 8, 15, 22, month.length].map((d) => (
              <text
                key={d}
                className="e-axis"
                x={x(d)}
                y={H - 8}
                textAnchor={
                  d === 1 ? "start" : d === month.length ? "end" : "middle"
                }
              >
                {d === 1 ? "1 Dec" : String(d)}
              </text>
            ))}
            <path className="e-area" d={area} />
            {capped ? null : (
              <line
                className="e-forecast"
                x1={x(last)}
                y1={y(spent)}
                x2={x(month.length)}
                y2={y(endForecast)}
              />
            )}
            <line
              className="e-cap-line"
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(month.capCents)}
              y2={y(month.capCents)}
            />
            <text
              className="e-ref"
              x={width - PAD.right}
              y={y(month.capCents) - 6}
              textAnchor="end"
            >
              Cap {dollars(month.capCents)}
            </text>
            <path className="e-spent" d={line} />
            <circle className="e-dot" cx={x(last)} cy={y(spent)} r="5" />
            {sel !== null ? (
              <g className="e-tip">
                <line
                  className="e-cross"
                  x1={x(sel)}
                  x2={x(sel)}
                  y1={PAD.top}
                  y2={PAD.top + plotH}
                />
                <rect
                  className="e-tip-box"
                  x={tipX}
                  y={2}
                  width={tipW}
                  height={40}
                  rx="8"
                />
                <text className="e-tip-value" x={tipX + 10} y={19}>
                  {money(selValue)}
                </text>
                <text className="e-tip-label" x={tipX + 10} y={35}>
                  {sel} Dec{sel > last ? " · forecast" : " · so far"}
                </text>
              </g>
            ) : null}
            <rect
              className="e-hit"
              x={PAD.left}
              y={0}
              width={plotW}
              height={H}
              onPointerMove={pick}
              onPointerLeave={() => setDay(null)}
            />
          </svg>
        ) : null}
      </div>
      <div className="e-scrub">
        <label className="t-meta" htmlFor={`${id}-day`}>
          Move through the month
        </label>
        <input
          id={`${id}-day`}
          type="range"
          min={1}
          max={capped ? last : month.length}
          value={sel ?? last}
          aria-valuetext={dayText(sel ?? last)}
          onChange={(event) => setDay(Number(event.target.value))}
        />
      </div>
      <details className="a-fold e-fold">
        <summary>Show as a table</summary>
        <div className="e-table-wrap">
          <table className="e-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">That day</th>
                <th scope="col">So far</th>
              </tr>
            </thead>
            <tbody>
              {month.days.map((amount, index) => (
                <tr key={index}>
                  <th scope="row">{index + 1} Dec</th>
                  <td>{money(amount)}</td>
                  <td>{money(totals[index] ?? 0)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Cap</th>
                <td>–</td>
                <td>{dollars(month.capCents)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
      <p className="t-meta e-legend">
        Solid line: spent. Dashed in the same colour: the forecast. Dashed grey:
        the cap.
      </p>
    </Card>
  )
}
