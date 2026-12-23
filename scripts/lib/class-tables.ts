import { fileURLToPath } from "node:url"
import { cn } from "cn/vite"

/** What `cn` (src/lib/utils.ts) merges with: tables fitted to the classes in
 *  our source and the theme in app.css, made before the browser needs them
 *  (DN-41). The file is generated and git-ignored, in its own folder, so
 *  Tailwind and the coverage count don't read it. */
export const CLASS_TABLES = {
  cwd: fileURLToPath(new URL("../..", import.meta.url)),
  content: ["src/**/*.{ts,tsx}"],
  css: "src/styles/app.css",
  out: ".cn/tables.ts",
}

/** Vite plugin: makes the tables at the start of a build, a dev server or a
 *  test run, and again when a class or the theme changes. */
export const classTables = () => cn(CLASS_TABLES)
