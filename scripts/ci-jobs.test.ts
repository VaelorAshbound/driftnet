import { readFileSync } from "node:fs"
import { expect, test } from "vite-plus/test"

// DN-38: CI runs `pnpm check:full` in parts, side by side. These keep a
// check from falling out of CI unnoticed.
const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const workflow = read(".github/workflows/ci.yml")
const { scripts } = JSON.parse(read("package.json")) as {
  scripts: Record<string, string>
}
/** Each job's name and its text. */
const jobs = new Map(
  workflow
    .slice(workflow.indexOf("\njobs:\n") + 7)
    .split(/^(?= {2}[\w-]+:$)/m)
    .map((text) => [/^ {2}([\w-]+):/.exec(text)?.[1] ?? "", text] as const)
)
/** Jobs of their own, never part of check:full. */
const APART = ["constraints", "zizmor", "db", "db-cleanup"]
const parts = [...jobs.keys()].filter((name) => name && !APART.includes(name))

test("every part of check:full has a job that runs it", () => {
  const commands = scripts["check:full"]?.split(" && ") ?? []
  expect(commands).toHaveLength(4)
  for (const command of commands) {
    const script = command.replace("pnpm -s ", "")
    const run = new RegExp(`run: pnpm ${script}( --shard="\\$SHARD")?$`, "m")
    const running = parts.filter((name) => run.test(jobs.get(name) ?? ""))
    expect({ script, jobs: running.length }).toEqual({ script, jobs: 1 })
  }
})

test("the check a merge needs waits for all of them, and always runs", () => {
  const gate = jobs.get("constraints") ?? ""
  expect(gate).toContain(`needs: [${parts.join(", ")}]`)
  expect(gate).toContain("if: always()")
  expect(gate).toContain('all(.[]; .result == "success")')
})

test("no part is conditional or allowed to fail", () => {
  const loose = parts.filter((name) =>
    /^ +(if|continue-on-error):/m.test(jobs.get(name) ?? "")
  )
  expect(loose).toEqual([])
})
