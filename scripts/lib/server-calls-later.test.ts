import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { build, type Plugin, type Rolldown } from "vite"
import { expect, onTestFinished, test } from "vite-plus/test"
import { serverCallsLater } from "./server-calls-later"

const RPC = "@tanstack/react-start/client-rpc"

/** The files of a build with one page, which holds `code`. */
async function built(code: string, ...more: Plugin[]) {
  const page: Plugin = {
    name: "page",
    resolveId: (id) => (id === "page" ? id : undefined),
    // Start's own build keeps only the browser's half of this file.
    load: (id) =>
      id === "page"
        ? code
        : id.endsWith("/getStartOptions.js")
          ? "export const getStartOptions = () => undefined"
          : undefined,
  }
  const { output } = (await build({
    configFile: false,
    logLevel: "silent",
    define: { "process.env.TSS_SERVER_FN_BASE": '"/_fn/"' },
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      rolldownOptions: { input: "page", preserveEntrySignatures: "strict" },
    },
    plugins: [page, ...more],
  })) as Rolldown.RolldownOutput
  return output.filter((file) => file.type === "chunk")
}

const CALL = `export { createClientRpc } from "${RPC}"`
const has = (what: string) => (file: { code: string }) =>
  file.code.includes(what)

test("without it, a page carries what calls a server function", async () => {
  const files = await built(CALL)
  expect(files.find((file) => file.isEntry)?.code).toContain("toJSONAsync")
})

test("what calls a server function comes with the first call", async () => {
  const files = await built(CALL, serverCallsLater())
  const page = files.find((file) => file.isEntry)
  expect(page?.code).not.toContain("toJSONAsync")
  const later = files.filter(has("toJSONAsync"))
  expect(later.map((file) => file.isDynamicEntry)).toStrictEqual([true])
  expect(page?.dynamicImports).toStrictEqual([later[0]?.fileName])
})

test("a server function still answers", async () => {
  const folder = await mkdtemp(join(tmpdir(), "server-calls-"))
  onTestFinished(() => rm(folder, { recursive: true }))
  const files = await built(CALL, serverCallsLater())
  for (const { fileName, code } of files) {
    await mkdir(dirname(join(folder, fileName)), { recursive: true })
    await writeFile(join(folder, fileName), code)
  }
  await writeFile(join(folder, "package.json"), '{ "type": "module" }')
  const page = files.find((file) => file.isEntry)?.fileName ?? ""
  const { createClientRpc } = (await import(
    /* @vite-ignore */ pathToFileURL(join(folder, page)).href
  )) as {
    createClientRpc: (id: string) => (call: object) => Promise<unknown>
  }
  const asked: string[] = []
  const answer = await createClientRpc("add")({
    method: "POST",
    data: { a: 1n },
    fetch: async (url: string, { body }: { body: string }) => {
      asked.push(url, body)
      return Response.json({ sum: 2 })
    },
  })
  expect(answer).toStrictEqual({ sum: 2 })
  expect(asked[0]).toBe("/_fn/add")
  expect(asked[1]).toContain('"1"')
})

test("a library that moved its file stops the build", async () => {
  await expect(
    built("export const nothing = 1", serverCallsLater())
  ).rejects.toThrow("update scripts/lib/server-calls-later.ts")
})
