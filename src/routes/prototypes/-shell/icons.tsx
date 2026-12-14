// DN-11 prototype: icons on a 24px grid, drawn in currentColor. The tab bar
// has no labels, so each tab icon has to be read at a glance: an active tab
// gets a heavier, partly filled drawing.
import type { ReactNode } from "react"
import type { ScreenId } from "./data"

function Icon({
  children,
  size = 24,
  weight = 2,
}: {
  children: ReactNode
  size?: number
  weight?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

const SCREEN_PATHS: Record<ScreenId, (on: boolean) => ReactNode> = {
  // A sun coming up over the line.
  today: (on) => (
    <>
      <path d="M3 18h18" />
      <path
        d="M6.5 18a5.5 5.5 0 0 1 11 0Z"
        fill={on ? "currentColor" : "none"}
      />
      <path d="M12 5.5v2.3M4.9 9.4l1.7 1.6M19.1 9.4l-1.7 1.6" />
    </>
  ),
  // A sweep finding a dot.
  leads: (on) => (
    <>
      <circle cx="11" cy="11" r="7.5" />
      <circle
        cx="11"
        cy="11"
        r="3"
        fill={on ? "currentColor" : "none"}
        stroke={on ? "none" : "currentColor"}
      />
      <path d="m16.6 16.6 4.4 4.4" />
    </>
  ),
  // A paper plane: these go out when you say so.
  approve: (on) => (
    <path
      d="M20.5 3.5 10.6 13.4M20.5 3.5 14.2 20.3a.5.5 0 0 1-.93.03L10.6 13.4l-6.93-2.67a.5.5 0 0 1 .03-.93Z"
      fill={on ? "currentColor" : "none"}
      fillOpacity={on ? 0.32 : 0}
    />
  ),
  // A speech bubble: someone wrote back.
  inbox: (on) => (
    <path
      d="M12 4c4.7 0 8.5 3.3 8.5 7.4S16.7 18.8 12 18.8c-1 0-1.9-.14-2.8-.4L5 20.5l.9-3.7C4.4 15.4 3.5 13.5 3.5 11.4 3.5 7.3 7.3 4 12 4Z"
      fill={on ? "currentColor" : "none"}
      fillOpacity={on ? 0.32 : 0}
    />
  ),
  // Coins.
  deals: (on) => (
    <>
      <ellipse
        cx="12"
        cy="7"
        rx="7.5"
        ry="3.2"
        fill={on ? "currentColor" : "none"}
        fillOpacity={on ? 0.32 : 0}
      />
      <path d="M4.5 7v5c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2V7" />
      <path d="M4.5 12v5c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2v-5" />
    </>
  ),
  proof: () => (
    <>
      <rect x="4" y="4" width="7" height="16" rx="2" />
      <rect x="13" y="4" width="7" height="16" rx="2" />
      <path d="m15.3 12 1.5 1.5 2-2.6" />
    </>
  ),
  ideas: () => (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" />
    </>
  ),
  audit: () => (
    <>
      <path d="M4 14a8 8 0 0 1 16 0" />
      <path d="m12 14 3.5-4.5" />
      <path d="M4 18h16" />
    </>
  ),
  settings: () => (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
}

export function ScreenIcon({
  id,
  on = false,
  size,
}: {
  id: ScreenId
  on?: boolean
  size?: number
}) {
  return (
    <Icon size={size} weight={on ? 2.2 : 2}>
      {SCREEN_PATHS[id](on)}
    </Icon>
  )
}

export function PlusIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.2}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  )
}

export function MenuIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.2}>
      <path d="M5 9h14M5 15h9" />
    </Icon>
  )
}

export function SendIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.2}>
      <path d="M20.5 3.5 10.6 13.4M20.5 3.5 14.2 20.3a.5.5 0 0 1-.93.03L10.6 13.4l-6.93-2.67a.5.5 0 0 1 .03-.93Z" />
    </Icon>
  )
}

export function CheckIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.4}>
      <path d="m5.5 12.5 4 4 9-9.5" />
    </Icon>
  )
}

export function LaterIcon({ size }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4.5v4h4" />
      <path d="M12 8v4.2l2.6 1.6" />
    </Icon>
  )
}

export function ArrowIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.2}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  )
}

export function CloseIcon({ size }: { size?: number }) {
  return (
    <Icon size={size} weight={2.2}>
      <path d="m7 7 10 10M17 7 7 17" />
    </Icon>
  )
}
