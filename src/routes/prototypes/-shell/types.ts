import type { Demo } from "./data"

export type Theme = "system" | "light" | "dark"
export type Accent = 1 | 2 | 3 | 4
export type VariantProps = { demo: Demo; theme: Theme; accent: Accent }
