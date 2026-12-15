import { createCn } from "cn/config"

/** tokens.md's type scale: the --text-* sizes in app.css. */
export const TYPE_SIZES = [
  "display",
  "title",
  "heading",
  "body",
  "body-strong",
  "label",
  "meta",
  "badge",
] as const

/**
 * shadcn's `cn`, told our theme: `text-label` is a font size, so it merges
 * against `text-body`, not against `text-primary-foreground` (shadcn's
 * components import it from here, components.json `utils`).
 */
export const cn = createCn({
  extend: { classGroups: { "font-size": [{ text: [...TYPE_SIZES] }] } },
})
