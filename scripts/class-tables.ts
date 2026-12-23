// The class tables once, without Vite: `pnpm install` runs this (`prepare`),
// so the type check has the file src/lib/utils.ts imports (DN-41).
import { build } from "cn/build"
import { CLASS_TABLES } from "./lib/class-tables.ts"

const { warnings } = await build(CLASS_TABLES)
for (const warning of warnings) console.warn(warning)
