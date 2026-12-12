import { describe, expect, test } from "vite-plus/test"
import {
  type Api,
  ciBranchName,
  connectionUri,
  createCiBranch,
  deleteCiBranch,
  githubCommands,
} from "./ci-neon-branch.ts"

type Call = { method: string; path: string; body?: unknown }

/** A fake Neon API: answers by "METHOD path" prefix, records every call. */
function fakeApi(answers: Record<string, { status: number; json: unknown }>) {
  const calls: Call[] = []
  const api: Api = async (method, path, body) => {
    calls.push({ method, path, body })
    const key = Object.keys(answers).find((k) =>
      `${method} ${path}`.startsWith(k)
    )
    if (!key) throw new Error(`unexpected call ${method} ${path}`)
    return answers[key] as { status: number; json: unknown }
  }
  return { api, calls }
}

const branches = (...names: string[]) => ({
  status: 200,
  json: {
    branches: names.map((name, i) => ({
      id: `br-${name}`,
      name,
      default: i === 0,
    })),
  },
})

const NOW = new Date("2026-12-12T18:00:00Z")
const URI =
  "postgresql://app:p%40ss-word@ep-x.c-12.us-east-1.aws.neon.tech/driftnet?sslmode=require"

describe("ciBranchName", () => {
  test("names the branch after the run and attempt", () => {
    expect(ciBranchName("4812345", "2")).toBe("ci-4812345-2")
  })

  test.each([
    ["", "1"],
    ["12;rm", "1"],
    ["12", "x"],
  ])("refuses run %j attempt %j", (run, attempt) => {
    expect(() => ciBranchName(run, attempt)).toThrow(
      "GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT must be numbers"
    )
  })
})

describe("createCiBranch", () => {
  test("branches from the default branch, with a read-write endpoint, expiring in an hour", async () => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches": branches("main"),
      "POST /projects/ci-proj/branches": {
        status: 201,
        json: { branch: { id: "br-new", name: "ci-1-1" } },
      },
    })
    const made = await createCiBranch(api, "ci-proj", "ci-1-1", NOW)
    expect(made).toEqual({ id: "br-new", name: "ci-1-1" })
    expect(calls[1]).toEqual({
      method: "POST",
      path: "/projects/ci-proj/branches",
      body: {
        branch: {
          name: "ci-1-1",
          parent_id: "br-main",
          expires_at: "2026-12-12T19:00:00.000Z",
        },
        endpoints: [{ type: "read_write" }],
      },
    })
  })

  test("stops before creating a sixth branch", async () => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches": branches("main", "a", "b", "c", "d"),
    })
    await expect(createCiBranch(api, "ci-proj", "ci-1-1", NOW)).rejects.toThrow(
      "5 of at most 5 branches: no room for one more"
    )
    expect(calls.map((c) => c.method)).toEqual(["GET"])
  })

  test("an unexpected listing is an error, never an empty project", async () => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches": { status: 200, json: { oops: 1 } },
    })
    await expect(createCiBranch(api, "ci-proj", "ci-1-1", NOW)).rejects.toThrow(
      "unexpected Neon API response"
    )
  })

  test("a failed create reports the status only", async () => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches": branches("main"),
      "POST /projects/ci-proj/branches": { status: 422, json: { x: 1 } },
    })
    await expect(createCiBranch(api, "ci-proj", "ci-1-1", NOW)).rejects.toThrow(
      "Neon API answered 422"
    )
  })
})

describe("connectionUri", () => {
  test("asks for the app role on the driftnet database of that branch", async () => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/connection_uri": {
        status: 200,
        json: { uri: URI },
      },
    })
    await expect(connectionUri(api, "ci-proj", "br-new")).resolves.toBe(URI)
    expect(calls[0]?.path).toBe(
      "/projects/ci-proj/connection_uri?branch_id=br-new&database_name=driftnet&role_name=app"
    )
  })

  test.each([
    ["https://app:pw@host/driftnet"],
    ["postgresql://app@host/driftnet"],
    ["postgresql://app:pw@host/driftnet\nEVIL=1"],
  ])("refuses %j", async (uri) => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/connection_uri": { status: 200, json: { uri } },
    })
    await expect(connectionUri(api, "ci-proj", "br-new")).rejects.toThrow(
      "unexpected connection URI"
    )
  })
})

describe("githubCommands", () => {
  test("masks the URL and the password before the URL goes into GITHUB_ENV", () => {
    expect(githubCommands(URI)).toEqual({
      masks: [
        `::add-mask::${URI}`,
        "::add-mask::p%40ss-word",
        "::add-mask::p@ss-word",
      ],
      env: `TEST_DATABASE_URL=${URI}\n`,
    })
  })
})

describe("deleteCiBranch", () => {
  test("deletes a ci- branch", async () => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": {
        status: 200,
        json: { branch: { id: "br-new", name: "ci-1-1", default: false } },
      },
      "DELETE /projects/ci-proj/branches/br-new": { status: 200, json: {} },
    })
    await expect(deleteCiBranch(api, "ci-proj", "br-new")).resolves.toBe(
      "deleted"
    )
    expect(calls.map((c) => c.method)).toEqual(["GET", "DELETE"])
  })

  test("a branch that already expired is fine", async () => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": { status: 404, json: {} },
    })
    await expect(deleteCiBranch(api, "ci-proj", "br-new")).resolves.toBe("gone")
  })

  test.each([
    [{ id: "br-main", name: "main", default: true }],
    [{ id: "br-x", name: "dev", default: false }],
    [{ id: "br-x", name: "ci-1-1", default: true }],
  ])("never deletes %j", async (branch) => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches/": { status: 200, json: { branch } },
    })
    await expect(deleteCiBranch(api, "ci-proj", branch.id)).rejects.toThrow(
      "not a CI branch"
    )
    expect(calls.map((c) => c.method)).toEqual(["GET"])
  })

  test("refuses an id that is not a branch id", async () => {
    const { api, calls } = fakeApi({})
    await expect(deleteCiBranch(api, "ci-proj", "../projects")).rejects.toThrow(
      "not a Neon branch id"
    )
    expect(calls).toEqual([])
  })
})
