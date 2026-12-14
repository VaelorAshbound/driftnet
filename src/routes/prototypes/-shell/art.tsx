// DN-11 prototype: every picture is drawn here as inline SVG: the page's CSP
// allows no data: or third-party images. A lead IS a website, so each one
// gets a small drawn "screenshot" with the problem the audit found ringed;
// people get drawn portraits. All of it is invented.
import { useId, type ReactNode } from "react"
import type { PersonId, SiteId } from "./data"

function useSafeId(prefix: string) {
  return prefix + useId().replaceAll(/[^a-zA-Z0-9]/g, "")
}

/** The ring the audit draws around what is wrong. */
function Flag({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={r + 2.5}
        fill="none"
        stroke="#1a0503"
        strokeOpacity="0.35"
        strokeWidth="6"
      />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeWidth="4.5" />
      <circle
        cx={x}
        cy={y}
        r={r}
        fill="none"
        stroke="#ff3d2e"
        strokeWidth="2.6"
        strokeDasharray="7 5"
        strokeLinecap="round"
      />
    </g>
  )
}

function Roofing({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a2e" />
          <stop offset="0.45" stopColor="#ff9a52" />
          <stop offset="0.8" stopColor="#ffd59a" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bd462c" />
          <stop offset="1" stopColor="#7a2413" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill={`url(#${id}s)`} />
      <circle cx="306" cy="104" r="62" fill="#fff1c9" fillOpacity="0.5" />
      <circle cx="306" cy="104" r="40" fill="#fff6dd" />
      <path
        d="M0 268 64 226l56 30 62-50 76 56 62-36 80 50v124H0Z"
        fill="#e46a3a"
        fillOpacity="0.6"
      />
      <path d="M-40 400 118 236l168 164Z" fill={`url(#${id}r)`} />
      <path d="M196 400 322 282l128 118Z" fill="#9c341d" />
      <path
        d="M86 268 50 300m86-52-70 64m118-34-58 54m-78 26 32-28m64 28 32-28m150-12 26-22m10 50 32-28"
        stroke="#5c1a0c"
        strokeOpacity="0.4"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <rect x="152" y="218" width="22" height="46" rx="3" fill="#6d2110" />
      <text
        x="28"
        y="134"
        fontSize="10.5"
        fontWeight="800"
        letterSpacing="2.2"
        fill="#fff"
      >
        NORTHFIELD ROOFING
      </text>
      <text
        x="28"
        y="164"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.6"
        fill="#fff"
      >
        Roofs that outlast
      </text>
      <text
        x="28"
        y="191"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.6"
        fill="#fff"
      >
        the weather.
      </text>
      {/* The quote form, and the cookie banner on top of its button. */}
      <rect x="216" y="206" width="158" height="124" rx="16" fill="#fffaf2" />
      <text x="232" y="230" fontSize="11" fontWeight="800" fill="#5c1a0c">
        Free quote
      </text>
      <rect x="232" y="240" width="126" height="17" rx="6" fill="#f1dfc9" />
      <rect x="232" y="262" width="126" height="17" rx="6" fill="#f1dfc9" />
      <rect x="232" y="286" width="126" height="28" rx="14" fill="#e5552b" />
      <rect x="200" y="290" width="186" height="38" rx="11" fill="#1d1512" />
      <text x="214" y="313" fontSize="10" fontWeight="600" fill="#f4e9df">
        We use cookies
      </text>
      <rect x="322" y="300" width="52" height="18" rx="9" fill="#f4e9df" />
      <Flag x={296} y={298} r={34} />
    </>
  )
}

function Thread({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6a4bff" />
          <stop offset="0.55" stopColor="#3d21b3" />
          <stop offset="1" stopColor="#1b0e5e" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill={`url(#${id}s)`} />
      <circle cx="340" cy="84" r="130" fill="#9278ff" fillOpacity="0.42" />
      <circle cx="30" cy="390" r="110" fill="#ff7a2f" fillOpacity="0.5" />
      {/* A kestrel, folded from four triangles. */}
      <path d="m252 120 78-56 6 66Z" fill="#ffb347" />
      <path d="m252 120 84 10-36 46Z" fill="#ff7a2f" />
      <path d="m330 64 50 15-44 51Z" fill="#ffd48a" />
      <path d="m300 176 36-46 17 62Z" fill="#e2551c" />
      <text
        x="28"
        y="134"
        fontSize="10.5"
        fontWeight="800"
        letterSpacing="2.2"
        fill="#ffd48a"
      >
        KESTREL LABS
      </text>
      <rect x="28" y="196" width="282" height="140" rx="16" fill="#fff8ee" />
      <path
        d="M28 212a16 16 0 0 1 16-16h250a16 16 0 0 1 16 16v16H28Z"
        fill="#ff7a2f"
      />
      <rect x="42" y="205" width="14" height="14" rx="3.5" fill="#fff8ee" />
      <text x="64" y="217" fontSize="11" fontWeight="800" fill="#3d1400">
        Seeking freelancer
      </text>
      <text x="44" y="254" fontSize="15" fontWeight="800" fill="#1b0e5e">
        React Native contractor
      </text>
      <rect x="44" y="266" width="74" height="24" rx="12" fill="#5b3df5" />
      <text x="57" y="282" fontSize="11" fontWeight="800" fill="#fff">
        6 weeks
      </text>
      <rect x="124" y="266" width="64" height="24" rx="12" fill="#e9dcff" />
      <text x="136" y="282" fontSize="11" fontWeight="700" fill="#3a1fa8">
        Remote
      </text>
      <rect x="44" y="302" width="230" height="7" rx="3.5" fill="#e3d6c4" />
      <rect x="44" y="316" width="170" height="7" rx="3.5" fill="#e3d6c4" />
      <text
        x="28"
        y="164"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.6"
        fill="#fff"
      >
        Hiring now
      </text>
    </>
  )
}

function Clinic({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0c7f63" />
          <stop offset="0.6" stopColor="#2fb98a" />
          <stop offset="1" stopColor="#c4ecaa" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill={`url(#${id}s)`} />
      <circle cx="80" cy="40" r="150" fill="#0a654f" fillOpacity="0.55" />
      <circle cx="352" cy="92" r="84" fill="#e8ffd0" fillOpacity="0.5" />
      <circle cx="60" cy="400" r="120" fill="#e8ffd0" fillOpacity="0.28" />
      {/* A spine, as a soft curve of pebbles. */}
      <g fill="#f4ffe9">
        <rect
          x="334"
          y="44"
          width="34"
          height="15"
          rx="7.5"
          transform="rotate(-8 351 52)"
        />
        <rect
          x="328"
          y="65"
          width="38"
          height="15"
          rx="7.5"
          transform="rotate(-3 347 72)"
        />
        <rect x="326" y="86" width="40" height="15" rx="7.5" />
        <rect
          x="328"
          y="107"
          width="38"
          height="15"
          rx="7.5"
          transform="rotate(4 347 114)"
        />
        <rect
          x="334"
          y="128"
          width="34"
          height="15"
          rx="7.5"
          transform="rotate(9 351 135)"
        />
      </g>
      <text
        x="28"
        y="134"
        fontSize="10.5"
        fontWeight="800"
        letterSpacing="2.2"
        fill="#e8ffd0"
      >
        CEDAR HOLLOW
      </text>
      <text
        x="28"
        y="164"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.6"
        fill="#fff"
      >
        Feel aligned
      </text>
      <text
        x="28"
        y="191"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.6"
        fill="#fff"
      >
        again.
      </text>
      {/* The booking page that never finishes loading. */}
      <rect x="206" y="204" width="170" height="130" rx="16" fill="#fbfff6" />
      <text x="222" y="228" fontSize="11" fontWeight="800" fill="#0b4a3b">
        Book a visit
      </text>
      <g fill="#dcebd2">
        <rect x="222" y="238" width="30" height="24" rx="7" />
        <rect x="258" y="238" width="30" height="24" rx="7" />
        <rect x="294" y="238" width="30" height="24" rx="7" />
        <rect x="330" y="238" width="30" height="24" rx="7" />
        <rect x="222" y="268" width="30" height="24" rx="7" />
        <rect x="258" y="268" width="30" height="24" rx="7" />
        <rect x="294" y="268" width="30" height="24" rx="7" />
        <rect x="330" y="268" width="30" height="24" rx="7" />
        <rect x="222" y="300" width="138" height="22" rx="11" />
      </g>
      <circle cx="291" cy="278" r="17" fill="#fbfff6" />
      <circle
        cx="291"
        cy="278"
        r="10"
        fill="none"
        stroke="#c9dcc0"
        strokeWidth="4"
      />
      <path
        d="M291 268a10 10 0 0 1 10 10"
        fill="none"
        stroke="#0f8a6a"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="316" y="212" width="50" height="22" rx="11" fill="#0b4a3b" />
      <text x="327" y="227" fontSize="11" fontWeight="800" fill="#e8ffd0">
        6.2 s
      </text>
      <Flag x={291} y={278} r={30} />
    </>
  )
}

function Gym({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff2e7e" />
          <stop offset="0.5" stopColor="#c2185b" />
          <stop offset="1" stopColor="#4a0d3a" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill={`url(#${id}s)`} />
      <path d="M300-20h92L212 420h-92Z" fill="#ffe14a" />
      <path d="M408-20h40L268 420h-40Z" fill="#ffe14a" fillOpacity="0.45" />
      {/* A dumbbell. */}
      <g transform="rotate(-18 296 236)">
        <rect x="240" y="228" width="112" height="15" rx="7.5" fill="#1a1020" />
        <rect x="228" y="203" width="23" height="65" rx="9" fill="#1a1020" />
        <rect x="341" y="203" width="23" height="65" rx="9" fill="#1a1020" />
        <rect x="212" y="214" width="16" height="43" rx="7" fill="#1a1020" />
        <rect x="364" y="214" width="16" height="43" rx="7" fill="#1a1020" />
      </g>
      {/* The address bar says it out loud. */}
      <rect x="28" y="112" width="210" height="32" rx="16" fill="#fff" />
      <rect x="33" y="117" width="84" height="22" rx="11" fill="#ffe1de" />
      <path d="m45 123 5.5 10h-11Z" fill="#d1281a" />
      <text x="55" y="132" fontSize="10.5" fontWeight="800" fill="#b01e12">
        Not secure
      </text>
      <text x="124" y="132" fontSize="10.5" fontWeight="600" fill="#3a2a3a">
        ironvale.example
      </text>
      <text
        x="26"
        y="216"
        fontSize="50"
        fontWeight="800"
        letterSpacing="-1.5"
        fill="#fff"
      >
        IRON
      </text>
      <text
        x="26"
        y="262"
        fontSize="50"
        fontWeight="800"
        letterSpacing="-1.5"
        fill="#ffe14a"
      >
        VALE
      </text>
      <rect x="28" y="280" width="118" height="32" rx="16" fill="#1a1020" />
      <text
        x="51"
        y="300"
        fontSize="12"
        fontWeight="800"
        letterSpacing="1"
        fill="#ffe14a"
      >
        JOIN NOW
      </text>
      <Flag x={75} y={128} r={31} />
    </>
  )
}

const SITES: Record<SiteId, (props: { id: string }) => ReactNode> = {
  roofing: Roofing,
  thread: Thread,
  clinic: Clinic,
  gym: Gym,
}

/** A lead's website, drawn. Fills its box like a cover photo. */
export function SiteShot({ site }: { site: SiteId }) {
  const id = useSafeId("s")
  const Scene = SITES[site]
  return (
    <svg
      className="art-site"
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <Scene id={id} />
    </svg>
  )
}

type Look = {
  bg: string
  skin: string
  hair: string
  top: string
  cut: "short" | "bob" | "long" | "bun"
  beard?: boolean
  glasses?: boolean
}

const LOOKS: Record<Exclude<PersonId, "desk">, Look> = {
  dana: {
    bg: "#ffb08a",
    skin: "#f3cdb0",
    hair: "#8a3b1c",
    top: "#1f5a66",
    cut: "bob",
  },
  priya: {
    bg: "#b7a4ff",
    skin: "#b97a52",
    hair: "#1d1424",
    top: "#ff7a59",
    cut: "long",
  },
  mark: {
    bg: "#9fdcb9",
    skin: "#ecc19c",
    hair: "#aab0b6",
    top: "#1f3b57",
    cut: "short",
    glasses: true,
  },
  owen: {
    bg: "#7fd6ee",
    skin: "#dba77e",
    hair: "#2c2018",
    top: "#f2b632",
    cut: "short",
    beard: true,
  },
  mina: {
    bg: "#ffd166",
    skin: "#f2c6a4",
    hair: "#16121a",
    top: "#e0457b",
    cut: "bun",
  },
}

const CUTS: Record<Look["cut"], ReactNode> = {
  short: (
    <path d="M30 40c-3-15 6-25 18-25s21 10 18 25c-2-6-4-9-6-11-7 2-17 2-24-1-2 2-4 6-6 12Z" />
  ),
  bob: (
    <path d="M27 60c-6-26 5-45 21-45s27 19 21 45c-3-3-4-12-5-22-9 1-21-2-27-8-3 9-5 22-10 30Z" />
  ),
  long: (
    <path d="M24 82c-5-34 4-67 24-67s29 33 24 67c-4-2-7-22-8-42-9 0-20-3-26-9-3 13-6 38-14 51Z" />
  ),
  bun: (
    <>
      <circle cx="48" cy="12" r="9" />
      <path d="M30 42c-3-16 6-26 18-26s21 10 18 26c-2-6-5-10-8-13-6 2-14 2-20 0-3 3-6 7-8 13Z" />
    </>
  ),
}

/** A person, drawn: a flat bust in their own colours. */
export function Face({ who }: { who: PersonId }) {
  if (who === "desk")
    return (
      <svg
        className="art-face"
        viewBox="0 0 96 96"
        aria-hidden="true"
        focusable="false"
      >
        <rect width="96" height="96" fill="#ffe14a" />
        <path d="M22 66a26 26 0 0 1 52 0Z" fill="#1a1020" />
        <rect x="16" y="66" width="64" height="8" rx="4" fill="#1a1020" />
        <circle cx="48" cy="34" r="5" fill="#1a1020" />
      </svg>
    )
  const look = LOOKS[who]
  return (
    <svg
      className="art-face"
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="96" height="96" fill={look.bg} />
      {look.cut === "long" && <g fill={look.hair}>{CUTS.long}</g>}
      <path d="M10 100c2-22 17-32 38-32s36 10 38 32Z" fill={look.top} />
      <rect x="40" y="52" width="16" height="22" rx="8" fill={look.skin} />
      <rect
        x="40"
        y="52"
        width="16"
        height="12"
        fill="#000"
        fillOpacity="0.12"
      />
      <ellipse cx="48" cy="40" rx="17" ry="20" fill={look.skin} />
      {look.beard && (
        <path
          d="M31 42c0 13 7 20 17 20s17-7 17-20c-4 6-9 8-17 8s-13-2-17-8Z"
          fill={look.hair}
        />
      )}
      {look.cut !== "long" && <g fill={look.hair}>{CUTS[look.cut]}</g>}
      {look.cut === "long" && (
        <path
          d="M30 40c-3-15 6-25 18-25s21 10 18 25c-3-6-6-9-9-10-8 2-15 0-20-3-3 3-5 7-7 13Z"
          fill={look.hair}
        />
      )}
      {look.glasses && (
        <g fill="none" stroke="#1d2a3a" strokeWidth="2.2">
          <circle cx="40.5" cy="42" r="5.5" />
          <circle cx="55.5" cy="42" r="5.5" />
          <path d="M46 42h4" />
        </g>
      )}
    </svg>
  )
}

/** Paid per week: four bars, this week lit. */
export function WeekBars({ weeks }: { weeks: number[] }) {
  const top = Math.max(...weeks, 1)
  return (
    <svg
      className="art-bars"
      viewBox="0 0 124 64"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {weeks.map((cents, index) => {
        const height = Math.max(8, Math.round((cents / top) * 60))
        return (
          <rect
            key={index}
            className={
              index === weeks.length - 1 ? "art-bar art-bar-now" : "art-bar"
            }
            x={index * 32}
            y={64 - height}
            width="28"
            height={height}
            rx="9"
          />
        )
      })}
    </svg>
  )
}

/** A score out of 100 as a ring that fills. */
export function ScoreRing({ score }: { score: number }) {
  const length = 2 * Math.PI * 26
  return (
    <svg
      className="art-ring"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        className="art-ring-track"
        cx="32"
        cy="32"
        r="26"
        fill="none"
        strokeWidth="7"
      />
      <circle
        className="art-ring-fill"
        cx="32"
        cy="32"
        r="26"
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${(score / 100) * length} ${length}`}
        transform="rotate(-90 32 32)"
      />
    </svg>
  )
}

/** A thin bar for one audit category. */
export function Meter({ value }: { value: number }) {
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width={value} height="6" rx="3" />
    </svg>
  )
}
