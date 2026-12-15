import { describe, expect, it } from "vite-plus/test"
import { claimed, opened, type Claims, type Sub } from "./subpage"

const sub = (title: string, backTo: string, level = 1): Sub => ({
  title,
  backTo,
  level,
  onBack: () => {},
})
const owners = (claims: Claims) => claims.map((item) => item.owner)
const titles = (claims: Claims) => claims.map((item) => item.sub.title)

describe("claimed", () => {
  it("shows a run opened from Jobs on top, and gives the bar back on close", () => {
    const jobs = {}
    const run = {}
    const withJobs = claimed([], jobs, sub("Jobs", "Engine"))
    const withRun = claimed(withJobs, run, sub("Check job boards", "Jobs"))
    expect(titles(withRun)).toEqual(["Jobs", "Check job boards"])
    expect(titles(claimed(withRun, run, null))).toEqual(["Jobs"])
  })

  it("keeps a run above its job when the run claims first (both open on load)", () => {
    const job = {}
    const run = {}
    const runFirst = claimed(
      [],
      run,
      sub("Run, Today 13:00Z", "Check job boards", 2)
    )
    const both = claimed(runFirst, job, sub("Check job boards", "Jobs", 1))
    expect(titles(both)).toEqual(["Check job boards", "Run, Today 13:00Z"])
  })

  it("keeps a page under the one on top when it claims again", () => {
    const jobs = {}
    const run = {}
    const open = claimed(
      claimed([], jobs, sub("Jobs", "Engine", 1)),
      run,
      sub("Check job boards", "Jobs", 2)
    )
    const renamed = claimed(open, jobs, sub("Jobs", "Engine", 1))
    expect(titles(renamed)).toEqual(["Jobs", "Check job boards"])
  })

  it("ignores a page letting go of a bar it doesn't hold", () => {
    const jobs = {}
    const held = claimed([], jobs, sub("Jobs", "Engine"))
    expect(claimed(held, {}, null)).toEqual(held)
  })

  it("keeps one entry per page when a page claims again", () => {
    const section = {}
    const first = claimed([], section, sub("Identity", "Settings"))
    const again = claimed(first, section, sub("Offers", "Settings"))
    expect(titles(again)).toEqual(["Offers"])
  })

  it("ends where it started after React's dev double run", () => {
    const section = {}
    const mounted = claimed([], section, sub("Identity", "Settings"))
    const cleaned = claimed(mounted, section, null)
    const remounted = claimed(cleaned, section, sub("Identity", "Settings"))
    expect(titles(remounted)).toEqual(["Identity"])
  })
})

describe("opened", () => {
  it("is true when a page opens on top of a list", () => {
    const run = {}
    expect(opened([], claimed([], run, sub("Check job boards", "Jobs")))).toBe(
      true
    )
  })

  it("is true when a run replaces a job's page in one step", () => {
    const job = {}
    const run = {}
    const before = claimed([], job, sub("Check job boards", "Jobs"))
    const after = claimed(claimed(before, job, null), run, sub("Run", "Jobs"))
    expect(opened(owners(before), after)).toBe(true)
  })

  it("is false when a page closes and the one under it shows again", () => {
    const jobs = {}
    const run = {}
    const open = claimed(
      claimed([], jobs, sub("Jobs", "Engine")),
      run,
      sub("Check job boards", "Jobs")
    )
    expect(opened(owners(open), claimed(open, run, null))).toBe(false)
  })

  it("is false when nothing holds the bar", () => {
    const section = {}
    const open = claimed([], section, sub("Identity", "Settings"))
    expect(opened(owners(open), claimed(open, section, null))).toBe(false)
  })
})
