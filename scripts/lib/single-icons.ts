const IMPORT = /^import \{([^}]*)\} from "@phosphor-icons\/react"/gm
const ICON = /^(\w+)Icon( as \w+)?$/

/** The same icons, each from its own file. An import with anything else in
 *  it stays as it is. */
export function oneByOne(code: string): string {
  return code.replace(IMPORT, (whole, names: string) => {
    const wanted = names
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name && !name.startsWith("type "))
    if (!wanted.every((name) => ICON.test(name))) return whole
    const imports = wanted.map((name) =>
      name.replace(
        ICON,
        'import { $& } from "@phosphor-icons/react/dist/csr/$1"; '
      )
    )
    // Coverage and errors name a line.
    return imports.join("") + "\n".repeat(whole.split("\n").length - 1)
  })
}

/**
 * Vite plugin for the tests: the entry file of Phosphor loads its 1,512
 * icons, over a second for each test file that draws a screen (DN-99). The
 * build needs none of this: it leaves out what isn't used.
 * "Cannot find …/csr/Activity" means one of the 18 icons that got another
 * name: import that one.
 */
export function singleIcons() {
  return {
    name: "driftnet:single-icons",
    enforce: "pre" as const,
    transform: {
      filter: { id: /\.tsx?$/, code: "@phosphor-icons/react" },
      handler: (code: string) => ({ code: oneByOne(code), map: null }),
    },
  }
}
