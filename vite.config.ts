import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite-plus"
import { fileURLToPath } from "node:url"
import { voidPlugin } from "void"
import { classTables } from "./scripts/lib/class-tables"
import { iconWeights } from "./scripts/lib/icon-weights"
import { serverCallsLater } from "./scripts/lib/server-calls-later"
import { serviceWorker } from "./scripts/lib/service-worker"
import { singleIcons } from "./scripts/lib/single-icons"

// Vitest loads this file too. The app plugins stay out of tests: TanStack
// Start stops Vitest at startup ("Could not resolve entry for router entry"),
// and Void does not belong there (gotchas, "TanStack Start prerender").
const app = !process.env.VITEST

// Miniflare (dev and preview) won't start without a local connection string
// for the HYPERDRIVE binding. void/db connects with DATABASE_URL from .env
// first, so locally this placeholder only answers when that is missing: it
// points at a closed port and /api/health reports the database down.
process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE ??=
  "postgres://unused:unused@127.0.0.1:9/unused"

// Emergency only, owner approval (ADR 0002, "Removing the worker"):
// /sw.js is the kill worker and pages clear site data.
const EMERGENCY = process.env["DRIFTNET_SW_KILL"] === "1"

export const UNIT_TESTS = [
  "src/**/*.test.{ts,tsx}",
  "test/**/*.test.ts",
  "scripts/**/*.test.ts",
]
/** These change the folder they run in, which a thread can't. */
const OWN_PROCESS = ["scripts/lib/diff.test.ts"]

/** Bundled once for the unit tests: together they are some 500 small files,
 *  which each test file loaded again (DN-99). Left out: only slower. */
const BUNDLED = [
  "void/db",
  "void/schema-pg",
  "drizzle-orm",
  "drizzle-orm/pglite",
  "drizzle-orm/pg-core",
  "drizzle-orm/node-postgres",
  "better-auth",
  "better-auth/api",
  "better-auth/minimal",
  "better-auth/db",
  "better-auth/crypto",
  "better-auth/adapters/drizzle",
  "better-auth/plugins/two-factor",
  "better-auth/plugins/captcha",
  "@better-auth/passkey",
  "zod",
]

export default defineConfig({
  // Read by src/server.ts (the Worker): pages send Clear-Site-Data.
  define: { __DRIFTNET_SW_KILL__: JSON.stringify(EMERGENCY) },
  // 3300 and 3400 are taken by the other apps on this machine.
  server: { port: 3500, strictPort: true },
  preview: { port: 3501, strictPort: true },
  // Only our own two aliases (package.json "imports"). Not tsconfigPaths:
  // tsconfig maps void/db to Void's type declarations, so Vite would load
  // the .d.ts and `db` would be undefined (gotchas, "Void + TypeScript").
  resolve: {
    alias: [
      {
        find: /^#\//,
        replacement: fileURLToPath(new URL("src/", import.meta.url)),
      },
      {
        find: /^#test\//,
        replacement: fileURLToPath(new URL("test/", import.meta.url)),
      },
    ],
  },
  build: {
    // Never inline an asset as a data: URL: the page CSP allows fonts and
    // images only from 'self' (src/lib/csp.ts), so an inlined file would be
    // blocked. Every asset is its own file (e2e/built-worker.spec.ts).
    assetsInlineLimit: 0,
    rolldownOptions: { output: { sourcemapExcludeSources: true } },
  },
  plugins: app
    ? [
        // Void must come before the framework plugin (Void's TanStack Start
        // guide, node_modules/void/docs/integrations/frameworks). Without
        // its migrations at every dev start: they would run as the app role
        // in .env, which may not change tables (pnpm db:migrate does).
        voidPlugin().filter((plugin) => plugin.name !== "void:migrations"),
        // The design tokens and utilities (src/styles/app.css, DN-13).
        tailwindcss(),
        classTables(),
        iconWeights(),
        // These files only export. Told so, the build leaves one out of a
        // page that draws nothing with it (/dev/kit did load 18 kB).
        {
          name: "driftnet:ui-only-exports",
          transform: {
            filter: { id: /\/src\/components\/ui\// },
            handler: () => ({ moduleSideEffects: false }),
          },
        },
        serverCallsLater(),
        tanstackStart(),
        // After Start. The Rust port of React Compiler (oxc-transform-react),
        // not Babel. `all_errors` turns a component the compiler would skip
        // silently into a hard error, in dev, tests and the build.
        react({
          compiler: { logDiagnostics: true, panicThreshold: "all_errors" },
        }),
        // /sw.js with this build's precache list (DN-10, ADR 0002).
        serviceWorker({
          entry: fileURLToPath(new URL("src/sw.ts", import.meta.url)),
          killEntry: fileURLToPath(new URL("src/sw-kill.ts", import.meta.url)),
          publicDir: fileURLToPath(new URL("public", import.meta.url)),
          // Serve the kill worker as /sw.js.
          kill: EMERGENCY,
        }),
      ]
    : [classTables(), singleIcons()],
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import", "react", "jsx-a11y"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      // Only an Error's text is kept from the browser (hidden-error.ts,
      // DN-14). The router's own two aren't errors: they are answers.
      "typescript/only-throw-error": [
        "error",
        {
          allow: [
            {
              from: "package",
              package: "@tanstack/router-core",
              name: ["NotFoundError", "Redirect"],
            },
          ],
          allowThrowingAny: false,
          allowThrowingUnknown: false,
          allowRethrowing: true,
        },
      ],
      "typescript/prefer-promise-reject-errors": "error",
    },
    options: { typeAware: true, typeCheck: true },
    ignorePatterns: ["**/routeTree.gen.ts", ".void/", "dist/"],
    overrides: [
      {
        files: ["**/*.test.{ts,tsx}"],
        plugins: ["vitest"],
        rules: {
          // Tests throw odd things on purpose.
          "typescript/prefer-promise-reject-errors": "off",
          // expectLogged() (test/support/logs.ts, DN-20) is an assertion:
          // it throws when the event is missing or a line is unredacted.
          // An error, not a warning: warnings don't fail `vp check`.
          "vitest/expect-expect": [
            "error",
            {
              assertFunctionNames: [
                "expect",
                "expectTypeOf",
                "assert",
                "assertType",
                "*.expectLogged",
              ],
            },
          ],
        },
      },
      {
        // A false positive, off for this one file (owner, 2026-12-15, DN-13
        // T6): the switch is <input type="checkbox" role="switch">, which
        // eslint-plugin-jsx-a11y's own rule exempts (isSemanticRoleElement);
        // oxlint's port asks for aria-checked, which ARIA in HTML says not
        // to put on a native checkbox. ADR 0003.
        files: ["src/components/ui/switch.tsx"],
        rules: { "jsx-a11y/role-has-required-aria-props": "off" },
      },
    ],
  },
  fmt: {
    endOfLine: "lf",
    semi: false,
    singleQuote: false,
    tabWidth: 2,
    trailingComma: "es5",
    printWidth: 80,
    // The formatter rewrites Markdown (`*` globs become `_`) and Void's lock
    // file: keep planning files, wi items and generated files as written
    // (gotchas, Vite+ and Void deploys).
    ignorePatterns: [
      "pnpm-lock.yaml",
      "**/routeTree.gen.ts",
      "work/**",
      "docs/**",
      "tasks/**",
      "private/**",
      "*.md",
      "void.lock.json",
      // drizzle-kit writes and rewrites these: keep them as it writes them
      "db/migrations/meta/",
      ".void/",
      "dist/",
    ],
  },
  test: {
    // test/db/ needs a database, *.browser.test.* a browser: pnpm test:db
    // and pnpm test:browser (vitest.browser.config.ts).
    exclude: ["**/node_modules/**", "test/db/**", "**/*.browser.test.*"],
    deps: { optimizer: { ssr: { enabled: true, include: BUNDLED } } },
    // Threads start and load a fifth faster than processes (DN-99). A
    // project's lists are added to the ones out here, so `include` is not.
    projects: [
      {
        extends: true,
        test: {
          name: "threads",
          pool: "threads",
          include: UNIT_TESTS,
          exclude: OWN_PROCESS,
        },
      },
      {
        extends: true,
        test: { name: "own process", pool: "forks", include: OWN_PROCESS },
      },
    ],
    // CONSTRAINTS.md, "Coverage". Every source file is listed, tested or not,
    // so an untested file shows as 0% instead of hiding. Route files and the
    // two entry files are thin wiring that Playwright covers (DN-14); keep
    // this list in step with isCoveredSource in scripts/changed-coverage.ts.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/**/*.d.ts",
        "src/routeTree.gen.ts",
        "src/routes/**",
        "src/router.tsx",
        "src/server.ts",
      ],
      reporter: ["text-summary", "lcov"],
    },
  },
})
