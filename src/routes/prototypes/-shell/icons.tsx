// DN-11 prototype: line icons on a 24px grid, drawn in currentColor.
import type { ReactNode } from "react"
import type { TabId } from "./data"

function Icon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

const TAB_PATHS: Record<TabId, ReactNode> = {
  // A sun on the horizon.
  today: (
    <>
      <path d="M4 17h16" />
      <path d="M7.5 17a4.5 4.5 0 0 1 9 0" />
      <path d="M12 6.5V8.5M6 9.5l1.4 1.4M18 9.5l-1.4 1.4" />
    </>
  ),
  // A net.
  leads: (
    <>
      <path d="M4 6c5 3 11 3 16 0" />
      <path d="M4 6l3 13M20 6l-3 13M9.5 7.4 10 19M14.5 7.4 14 19" />
      <path d="M5.4 12c4.4 1.6 8.8 1.6 13.2 0M6.6 17c3.6 1 7.2 1 10.8 0" />
    </>
  ),
  approve: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.3 12.3 2.5 2.5 5-5.3" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13.5 6.3 6.6A1.5 1.5 0 0 1 7.7 5.5h8.6a1.5 1.5 0 0 1 1.4 1.1L20 13.5" />
      <path d="M4 13.5V17a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 17v-3.5h-4.5a3.5 3.5 0 0 1-7 0Z" />
    </>
  ),
  deals: (
    <>
      <ellipse cx="12" cy="7" rx="7" ry="2.8" />
      <path d="M5 7v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V7" />
      <path d="M5 12v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5" />
    </>
  ),
  more: (
    <>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" />
    </>
  ),
}

export function TabIcon({ id, size }: { id: TabId; size?: number }) {
  return <Icon size={size}>{TAB_PATHS[id]}</Icon>
}

export function CheckIcon({ size }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="m5.5 12.5 4 4 9-9.5" />
    </Icon>
  )
}

export function CloseIcon({ size }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="m7 7 10 10M17 7 7 17" />
    </Icon>
  )
}

export function ArrowIcon({ size }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  )
}
