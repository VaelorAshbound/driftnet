import { createCn } from "cn/engine"
import tables from "../../.cn/tables"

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
 * against `text-body`, not against `text-primary-foreground`, and
 * `ease-drawer` is a timing function (shadcn's components import it from
 * here, components.json `utils`). It knows both from app.css: the tables are
 * made at build time (scripts/lib/class-tables.ts).
 */
export const cn = createCn(tables)
