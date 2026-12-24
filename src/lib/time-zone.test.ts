import { expect, test } from "vite-plus/test"
import { isTimeZone } from "./time-zone.ts"

test.each(["UTC", "Europe/Berlin", "America/New_York"])("%s is one", (name) => {
  expect(isTimeZone(name)).toBe(true)
})

test.each(["", "Europe/Atlantis", "+01:00", "berlin"])("%o isn't", (name) => {
  expect(isTimeZone(name)).toBe(false)
})
