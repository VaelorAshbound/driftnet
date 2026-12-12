import { describe, expect, test } from "vite-plus/test"
import {
  APP_ROLE_CHECK_SQL,
  SETUP,
  checkAdoptable,
  checkAppRole,
  ciPlanLines,
  ciRepo,
  describeError,
  hasEnvironment,
  hostFor,
  newApiKey,
  orgOf,
  projectRecoveryLine,
  hyperdriveBody,
  mergeEnv,
  parseArgs,
  parseCfJson,
  parseJson,
  pgUrl,
  planLines,
  redact,
  setupStatements,
  staleCiKeys,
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

describe("ciPlanLines: what --plan --ci shows", () => {
  const plan = ciPlanLines().join("\n")

  test("a separate project with the same roles, on main only", () => {
    expect(plan).toContain("Neon project driftnet-ci")
    expect(plan).toContain("aws-us-east-1")
    expect(plan).toContain('CREATE ROLE "app" LOGIN NOSUPERUSER')
    expect(plan).not.toMatch(/branch dev|Hyperdrive|\.env/)
  })

  test("the key reaches that project only and goes straight into a GitHub secret", () => {
    expect(plan).toContain("GitHub environment neon-ci")
    expect(plan).toContain("NEON_API_KEY")
    expect(plan).toContain("limited to driftnet-ci")
    expect(plan).toContain("never printed")
    expect(plan).toContain("NEON_PROJECT_IDS")
  })
})

describe("newApiKey: the key from neon api-keys create", () => {
  test("takes the id and the key", () => {
    expect(newApiKey({ id: 3638465, key: "napi_x", name: "n" })).toEqual({
      id: "3638465",
      key: "napi_x",
    })
    expect(newApiKey({ id: "42", key: "napi_x" })).toEqual({
      id: "42",
      key: "napi_x",
    })
  })

  test.each([
    [{}],
    [{ id: 1, key: "" }],
    [{ id: 1, key: 1 }],
    [{ key: "napi_x" }],
    [{ id: "1; rm", key: "napi_x" }],
    [null],
    ["napi_x"],
  ])("refuses %j without quoting it", (value) => {
    expect(() => newApiKey(value)).toThrow(
      /^neon api-keys create returned no key$/
    )
  })
})

describe("staleCiKeys: older CI keys a rerun revokes", () => {
  const key = (id: number, name: string, project_id: string | null) => ({
    id,
    name,
    project_id,
    created_at: "2026-12-12T18:28:57Z",
  })

  test("only this project's driftnet-ci-github keys, never the new one", () => {
    const list = [
      key(5, "driftnet-ci-github", "ci-1"),
      key(4, "driftnet-ci-github", "ci-1"),
      key(3, "driftnet-ci-github", "other"),
      key(2, "another-app-ci", "ci-1"),
      key(1, "driftnet-ci-github", null),
    ]
    expect(staleCiKeys(list, "ci-1", "5")).toEqual(["4"])
  })

  test("revokes nothing unless the new key is listed as this project's", () => {
    const list = [
      key(4, "driftnet-ci-github", "ci-1"),
      key(5, "driftnet-ci-github", "other"),
    ]
    for (const keep of ["5", "6"]) {
      expect(() => staleCiKeys(list, "ci-1", keep)).toThrow(
        "the new key is not in neon api-keys list as this project's: nothing revoked"
      )
    }
  })

  test.each([[{}], [[{ id: "x" }]], [null]])("refuses %j", (value) => {
    expect(() => staleCiKeys(value, "ci-1", "5")).toThrow(
      "unexpected neon api-keys list output"
    )
  })
})

describe("ciRepo: the secrets go to a driftnet repository only", () => {
  test("takes owner/driftnet", () => {
    expect(ciRepo("VaelorAshbound/driftnet\n")).toBe("VaelorAshbound/driftnet")
  })

  test.each([["someone/other"], ["a/driftnet-old"], [""], ["a/b/driftnet"]])(
    "refuses %j",
    (value) => {
      expect(() => ciRepo(value)).toThrow(/is not a driftnet repository/)
    }
  )
})

describe("hasEnvironment: create neon-ci only when it is missing", () => {
  test("finds it by name on any page", () => {
    const pages = [
      { total_count: 31, environments: [{ name: "a" }] },
      { total_count: 31, environments: [{ name: "neon-ci" }] },
    ]
    expect(hasEnvironment(pages, "neon-ci")).toBe(true)
    expect(hasEnvironment([{ environments: [] }], "neon-ci")).toBe(false)
  })

  test.each([[{}], [[{}]], [{ environments: [] }], [null]])(
    'an unexpected answer %j is an error, never "missing"',
    (value) => {
      expect(() => hasEnvironment(value, "neon-ci")).toThrow(
        "unexpected GitHub environments output"
      )
    }
  )
})

describe("orgOf: the Neon organization that owns the project's keys", () => {
  test("takes org_id", () => {
    expect(orgOf({ id: "p", org_id: "org-flat-grass-1" })).toBe(
      "org-flat-grass-1"
    )
  })

  test.each([[{}], [{ org_id: 1 }], [{ org_id: "x --y" }], [null]])(
    "refuses %j",
    (value) => {
      expect(() => orgOf(value)).toThrow("neon projects get returned no org_id")
    }
  )
})

describe("projectRecoveryLine: what the failure output says about the project", () => {
  test("a project this run created can be deleted", () => {
    expect(projectRecoveryLine("p-1", false)).toBe(
      "Neon project p-1 (neon projects delete p-1)"
    )
  })

  test("a project that may be live is never offered for deletion", () => {
    expect(projectRecoveryLine("p-1", true)).toBe(
      "Neon project p-1 (it existed before this run and may be in use: keep it)"
    )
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
  test("a parse error never quotes the output", () => {
    expect(() => parseCfJson('{"password":"s3cret"')).toThrow(
      /^cf: output is not valid JSON$/
    )
  })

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

  test("the CI project is checked against its own name", () => {
    const ci = { ...fresh, name: "driftnet-ci" }
    expect(checkAdoptable(ci, "driftnet-ci")).toBeUndefined()
    expect(checkAdoptable(ci)).toMatch(/named driftnet-ci, not driftnet/)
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

describe("checkAppRole: the finished role really is limited", () => {
  const limited = {
    rolsuper: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolreplication: false,
    rolbypassrls: false,
    memberof: [],
    db_create: false,
    db_temp: false,
    public_create: false,
  }

  test("a role with no attributes and no groups passes", () => {
    expect(checkAppRole(limited)).toBeUndefined()
  })

  test("the role missing is a failure", () => {
    expect(checkAppRole(undefined)).toBe("role app does not exist")
  })

  test.each([
    "rolsuper",
    "rolcreatedb",
    "rolcreaterole",
    "rolreplication",
    "rolbypassrls",
  ] as const)("refuses %s", (flag) => {
    expect(checkAppRole({ ...limited, [flag]: true })).toBe(
      `role app has ${flag}`
    )
  })

  // A permission granted to app by hand, not through a group or attribute.
  test.each([
    ["db_create", "can create schemas in the database"],
    ["db_temp", "can create temporary tables"],
    ["public_create", "can create objects in schema public"],
  ] as const)("refuses %s", (column, message) => {
    expect(checkAppRole({ ...limited, [column]: true })).toBe(
      `role app ${message}`
    )
  })

  test("asks Postgres for those permissions directly", () => {
    expect(APP_ROLE_CHECK_SQL).toContain(
      "has_database_privilege(r.oid, current_database(), 'CREATE') as db_create"
    )
    expect(APP_ROLE_CHECK_SQL).toContain(
      "has_database_privilege(r.oid, current_database(), 'TEMP') as db_temp"
    )
    expect(APP_ROLE_CHECK_SQL).toContain(
      "has_schema_privilege(r.oid, 'public', 'CREATE') as public_create"
    )
  })

  test("refuses any group, neon_superuser above all", () => {
    expect(checkAppRole({ ...limited, memberof: ["neon_superuser"] })).toBe(
      "role app is a member of neon_superuser"
    )
  })

  test("reads the attributes and groups of role app", () => {
    expect(APP_ROLE_CHECK_SQL).toContain("from pg_roles r")
    expect(APP_ROLE_CHECK_SQL).toContain("pg_auth_members")
    expect(APP_ROLE_CHECK_SQL).toContain("r.rolname = 'app'")
  })

  // node-postgres returns a name[] column as the raw string "{}"; text[] is
  // parsed into an array. Found by running the check against Neon.
  test("asks for the groups as text[], which node-postgres parses", () => {
    expect(APP_ROLE_CHECK_SQL).toContain("g.rolname::text")
  })

  test("groups that didn't arrive as an array fail closed", () => {
    expect(checkAppRole({ ...limited, memberof: "{}" as never })).toBe(
      "role app: group list is not an array"
    )
  })
})

describe("setupStatements: the SQL a run sends to main", () => {
  const throwaway = "Ab3_-xYz0123456789abcdef"

  test("a new project creates the role, grants, then the throwaway", () => {
    const sql = setupStatements(false, throwaway)
    expect(sql[0]).toMatch(/^CREATE ROLE "app"/)
    expect(sql.at(-1)).toBe(`ALTER ROLE "app" PASSWORD '${throwaway}'`)
  })

  test("an adopted project with the role skips CREATE ROLE only", () => {
    const sql = setupStatements(true, throwaway)
    expect(sql.join("\n")).not.toContain("CREATE ROLE")
    expect(sql).toHaveLength(setupStatements(false, throwaway).length - 1)
  })
})

describe("parseArgs: what the command line asks for", () => {
  test.each([
    [["--plan"], { mode: "plan" }],
    [["--apply"], { mode: "apply" }],
    [["--apply", "--project", "p-1"], { mode: "apply", project: "p-1" }],
    [["--plan", "--ci"], { mode: "plan", ci: true }],
    [["--apply", "--ci"], { mode: "apply", ci: true }],
    [
      ["--apply", "--ci", "--project", "p-1"],
      { mode: "apply", ci: true, project: "p-1" },
    ],
  ])("%j", (argv, expected) => {
    expect(parseArgs(argv)).toEqual(expected)
  })

  test.each([
    [[]],
    [["--apply", "--project"]],
    [["--apply", "--project", "--plan"]],
    [["--apply", "--project", "../projects"]],
    [["--apply", "--x"]],
    [["--go"]],
    [["--ci"]],
    [["--plan", "--ci", "--ci"]],
    [["--apply", "--project", "p-1", "--ci"]],
  ])("refuses %j", (argv) => {
    expect(parseArgs(argv)).toBeUndefined()
  })
})

describe("parseJson: a parse error never quotes the output", () => {
  test("parses JSON", () => {
    expect(parseJson('{"a":1}', "x")).toEqual({ a: 1 })
  })

  test("throws a fixed message, without the text", () => {
    expect(() => parseJson('{"password":"s3cret"', "neon roles")).toThrow(
      /^neon roles: output is not valid JSON$/
    )
  })
})

describe("hostFor: a branch's host, from a listing with no passwords", () => {
  const endpoints = {
    endpoints: [
      { host: "ep-dev.example", branch_id: "br-d", type: "read_write" },
      { host: "ep-ro.example", branch_id: "br-m", type: "read_only" },
      { host: "ep-main.example", branch_id: "br-m", type: "read_write" },
    ],
  }
  const branches = [
    { id: "br-m", name: "main" },
    { id: "br-d", name: "dev" },
  ]

  test("the read-write endpoint of the named branch", () => {
    expect(hostFor(endpoints, branches, "main")).toBe("ep-main.example")
    expect(hostFor(endpoints, branches, "dev")).toBe("ep-dev.example")
  })

  test("no such branch or endpoint is an error", () => {
    expect(() => hostFor(endpoints, branches, "x")).toThrow("no branch x")
    expect(() => hostFor({ endpoints: [] }, branches, "main")).toThrow(
      "no read-write endpoint on main"
    )
  })
})
