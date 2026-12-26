import { expect, test } from "vite-plus/test"
import { oneByOne } from "./single-icons.ts"

// DN-99: the library's one entry file loads all of its icons, over a second
// for each test file that draws a screen.
const FROM = '"@phosphor-icons/react"'

test("each icon comes from its own file, under the same name", () => {
  expect(oneByOne(`import { BellIcon, HouseIcon as Home } from ${FROM}`)).toBe(
    'import { BellIcon } from "@phosphor-icons/react/dist/csr/Bell"; ' +
      'import { HouseIcon as Home } from "@phosphor-icons/react/dist/csr/House"; '
  )
})

test("types don't load anything, and every line keeps its number", () => {
  const code = `import {\n  BellIcon,\n  type IconProps,\n} from ${FROM}\nconst a = 1`
  const lines = oneByOne(code).split("\n")
  expect(lines).toHaveLength(5)
  expect(lines[4]).toBe("const a = 1")
  expect(lines.join("")).not.toContain("IconProps")
})

test.each([
  `import type { Icon } from ${FROM}`,
  `import { BellIcon, IconContext } from ${FROM}`,
  'import { Bell } from "./bell.tsx"',
  `const words = 'import { BellIcon } from ${FROM}'`,
])("left as it is: %s", (code) => {
  expect(oneByOne(code)).toBe(code)
})
