import { describe, expect, test } from "vite-plus/test"
import {
  type Api,
  ciBranchName,
  ciProject,
  connectionUri,
  createCiBranch,
  deleteCiBranch,
  githubCommands,
  runCreate,
} from "./ci-neon-branch.ts"

type Call = { method: string; path: string; body?: unknown }
type Answer = { status: number; json: unknown }

/**
 * A fake Neon API: answers by "METHOD path" prefix, records every call. A
 * list of answers is used in turn, the last one repeating.
 */
function fakeApi(answers: Record<string, Answer | Answer[]>) {
  const calls: Call[] = []
  const used = new Map<string, number>()
  const api: Api = async (method, path, body) => {
    calls.push({ method, path, body })
    const key = Object.keys(answers).find((k) =>
      `${method} ${path}`.startsWith(k)
    )
    if (!key) throw new Error(`unexpected call ${method} ${path}`)
    const answer = answers[key] as Answer | Answer[]
    if (!Array.isArray(answer)) return answer
    const turn = used.get(key) ?? 0
    used.set(key, turn + 1)
    return answer[Math.min(turn, answer.length - 1)] as Answer
  }
  return { api, calls }
}

const noWait = () => {
  const waits: number[] = []
  return { waits, sleep: async (ms: number) => void waits.push(ms) }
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
const OWNER_URI =
  "postgresql://driftnet_owner:0wner-pw@ep-x.c-12.us-east-1.aws.neon.tech/driftnet?sslmode=require"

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

  test.each([
    [{ oops: 1 }],
    [{ branch: { id: "br-x\nEVIL=1", name: "ci-1-1" } }],
    [{ branch: { id: "../projects", name: "ci-1-1" } }],
  ])("refuses the created branch %j", async (json) => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches": branches("main"),
      "POST /projects/ci-proj/branches": { status: 201, json },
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

  test("or for the owner role, which runs the migrations", async () => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/connection_uri": {
        status: 200,
        json: { uri: OWNER_URI },
      },
    })
    await expect(
      connectionUri(api, "ci-proj", "br-new", "driftnet_owner")
    ).resolves.toBe(OWNER_URI)
    expect(calls[0]?.path).toContain("&role_name=driftnet_owner")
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
  test("masks the URL and the password before the URL goes into GITHUB_OUTPUT", () => {
    expect(githubCommands(URI)).toEqual({
      masks: [
        `::add-mask::${URI}`,
        "::add-mask::p%40ss-word",
        "::add-mask::p@ss-word",
      ],
      output: `database-url=${URI}\n`,
    })
  })
})

describe("runCreate: the order that keeps cleanup and the logs safe", () => {
  const created = {
    status: 201,
    json: { branch: { id: "br-new", name: "ci-1-1" } },
  }
  const uri = [OWNER_URI, URI].map((u) => ({ status: 200, json: { uri: u } }))

  function run(
    answers: Record<string, Answer | Answer[]>,
    migrate = async (_url: string) => ["0001_things.sql"]
  ) {
    const events: string[] = []
    const { api: inner } = fakeApi(answers)
    const api: Api = async (method, path, body) => {
      events.push(`api ${method} ${path.split("?")[0]}`)
      return inner(method, path, body)
    }
    const done = runCreate({
      api,
      projectId: "ci-proj",
      name: "ci-1-1",
      now: NOW,
      migrate: (url) => {
        events.push(`migrate ${url}`)
        return migrate(url)
      },
      writeOutput: (line) => void events.push(`output ${line}`),
      log: (line) => void events.push(`log ${line}`),
    })
    return { events, done }
  }

  test("branch id first, masks before the URL, nothing secret logged", async () => {
    const { events, done } = run({
      "GET /projects/ci-proj/branches": [
        branches("main"),
        branches("main", "ci-1-1"),
      ],
      "POST /projects/ci-proj/branches": created,
      "GET /projects/ci-proj/connection_uri": uri,
    })
    await done
    expect(events).toEqual([
      "api GET /projects/ci-proj/branches",
      "api POST /projects/ci-proj/branches",
      "output branch-id=br-new\n",
      "log ci-neon-branch: created ci-1-1 (br-new)",
      "api GET /projects/ci-proj/branches",
      "api GET /projects/ci-proj/connection_uri",
      `log ::add-mask::${OWNER_URI}`,
      "log ::add-mask::0wner-pw",
      `migrate ${OWNER_URI}`,
      "log ci-neon-branch: 1 migration run",
      "api GET /projects/ci-proj/connection_uri",
      `log ::add-mask::${URI}`,
      "log ::add-mask::p%40ss-word",
      "log ::add-mask::p@ss-word",
      `output database-url=${URI}\n`,
      "log ci-neon-branch: database-url set (masked)",
    ])
    const logs = events.filter((e) => e.startsWith("log "))
    for (const line of logs.filter((l) => !l.startsWith("log ::add-mask::"))) {
      expect(line).not.toMatch(/p%40ss-word|p@ss-word|postgres/)
      expect(line).not.toContain("0wner-pw")
    }
    // The owner's URL stays in this process: later steps never get it.
    const outputs = events.filter((e) => e.startsWith("output ")).join()
    expect(outputs).not.toContain("driftnet_owner")
  })

  test("a migration that fails stops the run before the tests get a URL", async () => {
    const { events, done } = run(
      {
        "GET /projects/ci-proj/branches": [
          branches("main"),
          branches("main", "ci-1-1"),
        ],
        "POST /projects/ci-proj/branches": created,
        "GET /projects/ci-proj/connection_uri": uri,
      },
      () => Promise.reject(new Error("0001_things.sql failed"))
    )
    await expect(done).rejects.toThrow("0001_things.sql failed")
    expect(events).toContain("output branch-id=br-new\n")
    expect(events.some((e) => e.startsWith("output database-url"))).toBe(false)
  })

  test("the branch id is written even when the URL can't be fetched", async () => {
    const { events, done } = run({
      "GET /projects/ci-proj/branches": [
        branches("main"),
        branches("main", "ci-1-1"),
      ],
      "POST /projects/ci-proj/branches": created,
      "GET /projects/ci-proj/connection_uri": { status: 500, json: {} },
    })
    await expect(done).rejects.toThrow("Neon API answered 500")
    expect(events).toContain("output branch-id=br-new\n")
    expect(events.some((e) => e.startsWith("output database-url"))).toBe(false)
  })

  test("a run that raced past the cap refuses after saving its branch id", async () => {
    const { events, done } = run({
      "GET /projects/ci-proj/branches": [
        branches("main", "a", "b", "c"),
        branches("main", "a", "b", "c", "ci-1-1", "ci-2-1"),
      ],
      "POST /projects/ci-proj/branches": created,
    })
    await expect(done).rejects.toThrow(
      "6 of at most 5 branches after creating ci-1-1 (another run raced it)"
    )
    expect(events).toContain("output branch-id=br-new\n")
    expect(events.some((e) => e.includes("connection_uri"))).toBe(false)
  })
})

describe("ciProject: NEON_PROJECT_IDS holds exactly the CI project", () => {
  test.each([["frosty-dawn-1"], [" frosty-dawn-1 "], ["frosty-dawn-1,"]])(
    "%j",
    (value) => {
      expect(ciProject(value)).toBe("frosty-dawn-1")
    }
  )

  test.each([[undefined], [""], ["a-1,b-2"], ["../x"], ["A-1"]])(
    "refuses %j",
    (value) => {
      expect(() => ciProject(value)).toThrow(
        "NEON_PROJECT_IDS must hold the one CI project id"
      )
    }
  )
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
    await expect(
      deleteCiBranch(api, "ci-proj", "br-new", noWait().sleep)
    ).resolves.toBe("deleted")
    expect(calls.map((c) => c.method)).toEqual(["GET", "DELETE"])
  })

  test("a branch that already expired is fine", async () => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": { status: 404, json: {} },
    })
    await expect(
      deleteCiBranch(api, "ci-proj", "br-new", noWait().sleep)
    ).resolves.toBe("gone")
  })

  test.each([
    [{ id: "br-main", name: "main", default: true }],
    [{ id: "br-x", name: "dev", default: false }],
    [{ id: "br-x", name: "ci-1-1", default: true }],
  ])("never deletes %j", async (branch) => {
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches/": { status: 200, json: { branch } },
    })
    await expect(
      deleteCiBranch(api, "ci-proj", branch.id, noWait().sleep)
    ).rejects.toThrow("not a CI branch")
    expect(calls.map((c) => c.method)).toEqual(["GET"])
  })

  test("waits out a busy branch (423) and a Neon error (5xx)", async () => {
    const { waits, sleep } = noWait()
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": [
        { status: 503, json: {} },
        {
          status: 200,
          json: { branch: { id: "br-new", name: "ci-1-1", default: false } },
        },
      ],
      "DELETE /projects/ci-proj/branches/br-new": [
        { status: 423, json: {} },
        { status: 423, json: {} },
        { status: 200, json: {} },
      ],
    })
    await expect(deleteCiBranch(api, "ci-proj", "br-new", sleep)).resolves.toBe(
      "deleted"
    )
    expect(waits).toEqual([1000, 1000, 2000])
  })

  test("gives up after four tries with the last status", async () => {
    const { waits, sleep } = noWait()
    const { api, calls } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": { status: 500, json: {} },
    })
    await expect(
      deleteCiBranch(api, "ci-proj", "br-new", sleep)
    ).rejects.toThrow("Neon API answered 500")
    expect(calls).toHaveLength(4)
    expect(waits).toEqual([1000, 2000, 4000])
  })

  test("a branch gone between the check and the delete is fine", async () => {
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": {
        status: 200,
        json: { branch: { id: "br-new", name: "ci-1-1", default: false } },
      },
      "DELETE /projects/ci-proj/branches/br-new": [
        { status: 502, json: {} },
        { status: 404, json: {} },
      ],
    })
    await expect(
      deleteCiBranch(api, "ci-proj", "br-new", noWait().sleep)
    ).resolves.toBe("gone")
  })

  test("a refusal from Neon (4xx) is not retried", async () => {
    const { waits, sleep } = noWait()
    const { api } = fakeApi({
      "GET /projects/ci-proj/branches/br-new": { status: 401, json: {} },
    })
    await expect(
      deleteCiBranch(api, "ci-proj", "br-new", sleep)
    ).rejects.toThrow("Neon API answered 401")
    expect(waits).toEqual([])
  })

  test("refuses an id that is not a branch id", async () => {
    const { api, calls } = fakeApi({})
    await expect(
      deleteCiBranch(api, "ci-proj", "../projects", noWait().sleep)
    ).rejects.toThrow("not a Neon branch id")
    expect(calls).toEqual([])
  })
})
