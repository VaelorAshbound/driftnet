import type { Demo } from "./data"

export type Theme = "system" | "light" | "dark"
export type VariantProps = { demo: Demo; theme: Theme }
