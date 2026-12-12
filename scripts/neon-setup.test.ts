import { describe, expect, test } from "vite-plus/test"
import {
  SETUP,
  checkAdoptable,
  describeError,
  hyperdriveBody,
  mergeEnv,
  parseCfJson,
  pgUrl,
  planLines,
  redact,
} from "./neon-setup.ts"

describe("planLines: what --plan shows before anything is created", () => {
  const plan = planLines().join("\n")

  test("names every resource, its region and its settings", () => {
    expect(plan).toContain("Neon project driftnet")
    expect(plan).toContain("aws-us-east-1")
    expect(plan).toContain("Postgres 18")
    expect(plan).toContain("main")
    expect(plan).toContain("dev")
    expect(plan).toContain("Hyperdrive driftnet")
    expect(plan).toContain("caching off")
  })

  test("shows the exact SQL, which carries no password", () => {
    expect(plan).toContain('CREATE ROLE "app" LOGIN NOSUPERUSER')
    expect(plan).not.toMatch(/PASSWORD '(?!<random throwaway>)/)
    expect(plan).toContain("passwords set by Neon's API")
  })
})

describe("pgUrl: connection strings the app and migrations use", () => {
  test("verifies the server certificate and host name", () => {
    expect(
      pgUrl({ user: "app", password: "pw", host: "h.example", database: "d" })
    ).toBe("postgresql://app:pw@h.example/d?sslmode=verify-full")
  })

  test("encodes a password with URL characters", () => {
    expect(
      pgUrl({ user: "app", password: "a/b@c:d", host: "h", database: "d" })
    ).toBe("postgresql://app:a%2Fb%40c%3Ad@h/d?sslmode=verify-full")
  })
})

describe("mergeEnv: .env gains its keys, nothing else changes", () => {
  test("adds keys to an empty file", () => {
    expect(mergeEnv("", { A: "1", B: "2" })).toBe("A=1\nB=2\n")
  })

  test("replaces a key in place and keeps other lines and comments", () => {
    expect(mergeEnv("# local\nA=old\nC=3\n", { A: "new", B: "2" })).toBe(
      "# local\nA=new\nC=3\nB=2\n"
    )
  })

  test("refuses a value that would break the file", () => {
    expect(() => mergeEnv("", { A: "x\ny" })).toThrow("one line")
  })
})

describe("hyperdriveBody: the Hyperdrive the Worker reaches main through", () => {
  const body = hyperdriveBody({
    host: "ep-x.us-east-1.aws.neon.tech",
    password: "pw",
  })

  test("points at main's direct endpoint as the app role", () => {
    expect(body.origin).toEqual({
      scheme: "postgres",
      host: "ep-x.us-east-1.aws.neon.tech",
      port: 5432,
      database: SETUP.database,
      user: "app",
      password: "pw",
    })
  })

  test("caching off: reads must see the writes before them", () => {
    expect(body.caching).toEqual({ disabled: true })
  })

  test("no pinned CA: Neon's root changes, require mode checks WebPKI", () => {
    expect(body).not.toHaveProperty("mtls")
  })
})

describe("parseCfJson: cf prints a result_info line before list JSON", () => {
  test("reads JSON with and without that line", () => {
    expect(parseCfJson('{"id":"a"}')).toEqual({ id: "a" })
    expect(parseCfJson('result_info: {"page":1}\n[{"id":"b"}]')).toEqual([
      { id: "b" },
    ])
  })
})

describe("redact: a failure message never carries a secret", () => {
  test("replaces every secret, encoded or not", () => {
    expect(redact("auth failed for s3cr/t and s3cr%2Ft", ["s3cr/t", ""])).toBe(
      "auth failed for [secret] and [secret]"
    )
  })
})

describe("checkAdoptable: --project continues only in an untouched project", () => {
  const fresh = {
    name: "driftnet",
    branches: ["main"],
    roles: ["driftnet_owner"],
  }

  test("a fresh project from a failed first run is fine", () => {
    expect(checkAdoptable(fresh)).toBeUndefined()
  })

  test("refuses another project", () => {
    expect(checkAdoptable({ ...fresh, name: "desk" })).toMatch(/named desk/)
  })

  test("an app role from a run that stopped after its SQL is fine", () => {
    expect(
      checkAdoptable({ ...fresh, roles: ["driftnet_owner", "app"] })
    ).toBeUndefined()
  })

  test("refuses one that already has a dev branch or another role", () => {
    expect(checkAdoptable({ ...fresh, branches: ["main", "dev"] })).toMatch(
      /branches: main, dev/
    )
    expect(
      checkAdoptable({ ...fresh, roles: ["driftnet_owner", "someone"] })
    ).toMatch(/roles: driftnet_owner, someone/)
  })
})

describe("describeError: a failure says what failed, even with no message", () => {
  test("an AggregateError lists its inner errors and codes", () => {
    const inner = Object.assign(
      new Error("connect ECONNREFUSED 1.2.3.4:5432"),
      {
        code: "ECONNREFUSED",
      }
    )
    expect(describeError(new AggregateError([inner], ""))).toBe(
      "AggregateError: (ECONNREFUSED) connect ECONNREFUSED 1.2.3.4:5432"
    )
  })

  test("a plain error keeps its name and code", () => {
    const error = Object.assign(new Error("permission denied"), {
      code: "42501",
    })
    expect(describeError(error)).toBe("Error 42501: permission denied")
    expect(describeError("text")).toBe("text")
  })
})
