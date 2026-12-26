// Module boundaries (CONSTRAINTS.md, "Architecture"). The allowed direction
// between modules is read from CAPABILITY-MAP.md, so the map stays the one
// source of truth: a module may import only the modules it depends on there,
// directly or through them.
// Run: pnpm exec depcruise src --config .dependency-cruiser.cjs --output-type err
const { readFileSync } = require("node:fs")
const { join } = require("node:path")
const { readModuleMap, allowedFrom } = require("./scripts/lib/module-map.cjs")

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")

function directionRules(map) {
  const ids = [...map.keys()]
  return ids.map((id) => {
    const allowed = allowedFrom(map, id)
    const forbidden = ids.filter((m) => m !== id && !allowed.has(m))
    return {
      name: `module-direction-${id}`,
      comment: `${id} may import only ${[...allowed].join(", ") || "no other module"} (CAPABILITY-MAP.md)`,
      severity: "error",
      from: { path: `^src/modules/${escape(id)}/` },
      to: {
        path: forbidden.length
          ? `^src/modules/(${forbidden.map(escape).join("|")})/`
          : "^$NEVER",
      },
    }
  })
}

/** Who may read it: the rule "legal-name-is-for-pipeline". */
const LEGAL_NAME = "^src/modules/foundation/legal\\.ts$"

const moduleMap = readModuleMap(
  readFileSync(join(__dirname, "CAPABILITY-MAP.md"), "utf8")
)

module.exports = {
  forbidden: [
    {
      name: "no-module-internals",
      comment:
        "Another module is reached only through its index.ts, contract.ts or, by screens, client.ts (SPEC-foundation C0, ADR 0015).",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/" },
      to: {
        path: "^src/modules/[^/]+/",
        pathNot: [
          "^src/modules/$1/",
          "^src/modules/[^/]+/(index|contract|client)\\.tsx?$",
          LEGAL_NAME,
        ],
      },
    },
    {
      name: "client-is-for-screens",
      comment:
        "A client.ts runs in the browser: only screens (ui/, routes, components) import it (ADR 0015).",
      severity: "error",
      from: {
        path: "^src/",
        pathNot: ["^src/modules/[^/]+/ui/", "^src/(routes|components)/"],
      },
      to: { path: "^src/modules/[^/]+/client\\.tsx?$" },
    },
    {
      name: "client-is-for-the-browser",
      comment:
        "A client.ts hands out its module's own screen code: anything else would ship the server to the browser (ADR 0015).",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/client\\.tsx?$" },
      to: {
        path: ".",
        pathNot: ["^src/lib/", "^src/modules/$1/(ui/|contract\\.ts$)"],
      },
    },
    {
      name: "legal-name-is-for-pipeline",
      comment:
        "The owner's legal name goes into proposals, contracts and invoices, which `pipeline` makes, and nowhere else (SPEC-foundation C2).",
      severity: "error",
      from: {
        pathNot: [
          "^src/modules/pipeline/",
          "^src/modules/foundation/api/router\\.ts$",
          "\\.test\\.tsx?$",
        ],
      },
      to: { path: LEGAL_NAME },
    },
    {
      name: "app-uses-module-entry-points",
      comment:
        "Routes and the server reach a module through index.ts, contract.ts or its ui/ screens.",
      severity: "error",
      from: { path: "^src/(routes|server|lib|components)/|^src/[^/]+\\.tsx?$" },
      to: {
        path: "^src/modules/[^/]+/",
        pathNot: "^src/modules/[^/]+/((index|contract|client)\\.tsx?$|ui/)",
      },
    },
    {
      name: "lib-is-pure",
      comment: "src/lib holds pure helpers: no modules, no database.",
      severity: "error",
      from: { path: "^src/lib/" },
      to: {
        path: "^src/modules/|^void/db$|node_modules/(void|@orpc/server)/",
      },
    },
    {
      name: "lib-runs-in-the-browser",
      comment:
        "Contracts and screens import src/lib: nothing there may need Node.",
      severity: "error",
      from: { path: "^src/lib/", pathNot: "\\.test\\.tsx?$" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "contract-is-for-the-browser",
      comment:
        "A contract.ts is schemas only: the screens import it, so server code there would ship to the browser (SPEC-foundation C0).",
      severity: "error",
      from: { path: "^src/modules/[^/]+/contract\\.ts$" },
      to: {
        path: ".",
        pathNot: [
          "^src/lib/",
          "^src/modules/[^/]+/contract\\.ts$",
          "node_modules/(zod|@orpc/contract)/",
        ],
      },
    },
    ...directionRules(moduleMap),
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-test-code-in-app",
      comment: "App code never imports tests, test helpers or scripts.",
      severity: "error",
      from: { path: "^src/", pathNot: "\\.(test|spec)\\.tsx?$" },
      to: { path: "\\.(test|spec)\\.tsx?$|^test/|^scripts/" },
    },
    {
      name: "not-to-dev-dep",
      comment:
        "App code ships to the Worker and the browser: no devDependencies there.",
      severity: "error",
      from: { path: "^src/", pathNot: "\\.(test|spec)\\.tsx?$" },
      to: { dependencyTypes: ["npm-dev"], dependencyTypesNot: ["type-only"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "routeTree\\.gen\\.ts$" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"],
    },
  },
}
