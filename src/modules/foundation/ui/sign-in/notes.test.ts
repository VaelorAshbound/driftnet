import { describe, expect, test } from "vite-plus/test"
import {
  broughtHere,
  emailProblem,
  minutesUntil,
  noteFor,
  passkeyNote,
} from "./notes.ts"

const nothing = { offline: false, minutes: 0, asking: false, trouble: null }

describe("the note above the button", () => {
  test("none when nothing is in the way", () => {
    expect(noteFor(nothing)).toBeNull()
  })

  test("what you can't act on turns the button off, and comes first", () => {
    const all = {
      offline: true,
      minutes: 4,
      asking: true,
      trouble: "failed",
    } as const
    expect(noteFor(all)).toEqual({
      icon: "offline",
      text: "Signing in needs a connection.",
      off: true,
    })
    expect(noteFor({ ...all, offline: false })).toEqual({
      icon: "wait",
      text: "Too many tries. Try again in 4 minutes.",
      off: true,
    })
    expect(noteFor({ ...all, offline: false, minutes: 0 })).toEqual({
      icon: "check",
      text: "One quick check that you’re a person.",
      off: true,
    })
  })

  test.each([
    ["password", "Signing in needs a connection."],
    ["forgot", "Sending a link needs a connection."],
    ["reset", "Saving a password needs a connection."],
    ["confirm", "Confirming needs a connection."],
  ])("offline, %s says what waits", (step, words) => {
    expect(noteFor({ ...nothing, offline: true, step })?.text).toBe(words)
  })

  test("one minute is a minute", () => {
    expect(noteFor({ ...nothing, minutes: 1 })?.text).toBe(
      "Too many tries. Try again in 1 minute."
    )
  })

  test.each([
    ["expired", "That took too long. Sign in again."],
    ["used-up", "Too many wrong codes. Sign in again."],
    [
      "not-human",
      "The check that you’re a person didn’t work. Try again, or reload the page.",
    ],
    ["failed", "That didn’t go through. Try again."],
    ["signed-out", "You were signed out on this device."],
  ] as const)("%s: say so, and leave the button on", (trouble, text) => {
    expect(noteFor({ ...nothing, trouble })).toEqual({
      icon: "warning",
      text,
      off: false,
    })
  })
})

test("offline on the offer, it is the passkey that has to wait", () => {
  expect(noteFor({ ...nothing, offline: true, step: "offer" })?.text).toBe(
    "Adding a passkey needs a connection."
  )
})

test("what came of a passkey is no warning", () => {
  expect(noteFor({ ...nothing, trouble: "not-added" })?.icon).toBe("passkey")
  expect(passkeyNote("cancelled")).toEqual({
    icon: "passkey",
    text: "Nothing changed. Try again, or use your password.",
    off: false,
  })
})

test("the end of a wait is good news", () => {
  expect(noteFor({ ...nothing, trouble: "waited" })).toEqual({
    icon: "wait",
    text: "You can try again now.",
    off: false,
  })
})

test("what brought you here, and what only went wrong here", () => {
  for (const why of ["signed-out", "expired", "used-up"] as const)
    expect(broughtHere(why)).toBe(true)
  for (const other of ["not-human", "failed", "waited", null] as const)
    expect(broughtHere(other)).toBe(false)
})

test("minutes left, rounded up, and never below none", () => {
  const until = Date.UTC(2026, 0, 1)
  expect(minutesUntil(until, until - 60_000)).toBe(1)
  expect(minutesUntil(until, until - 60_001)).toBe(2)
  expect(minutesUntil(until, until - 1)).toBe(1)
  expect(minutesUntil(until, until)).toBe(0)
  expect(minutesUntil(until, until + 5_000)).toBe(0)
})

test.each([
  ["", "Enter your email."],
  ["owner", "That doesn’t look like an email address."],
  ["owner@example", "That doesn’t look like an email address."],
  ["owner @example.com", "That doesn’t look like an email address."],
  ["owner@example.com", undefined],
])("the email %j", (typed, problem) => {
  expect(emailProblem(typed)).toBe(problem)
})
