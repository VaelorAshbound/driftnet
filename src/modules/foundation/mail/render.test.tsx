import { describe, expect, test } from "vite-plus/test"
import { MAILS } from "./messages.ts"
import { renderMail } from "./render.tsx"

const link = "https://app.example.com/confirm-email#t0ken"
const newEmail = "new&<b>@example.com"
const all = [
  MAILS.resetPassword({ link }),
  MAILS.approveEmail({ link, newEmail }),
  MAILS.confirmEmail({ link }),
  MAILS.passwordChanged(),
  MAILS.passkeyAdded(),
  MAILS.passkeyRemoved(),
  MAILS.codesChanged(),
  MAILS.emailChanged(),
  MAILS.wrongCode(),
]

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#x27": "'" }
/** What a reader sees. */
const wordsOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&(amp|lt|gt|quot|#x27);/g,
      (_, name: keyof typeof ENTITIES) => ENTITIES[name]
    )

describe("every mail", () => {
  test.each(all)("$template reads the same with and without HTML", (mail) => {
    const { html, text } = renderMail(mail)
    expect(html).toMatch(/^<!DOCTYPE html>/)
    const words = wordsOf(html)
    for (const line of mail.lines) {
      expect(words).toContain(line)
      expect(text).toContain(line)
    }
    // A mail client gets nothing from us, and tells us nothing.
    expect(html).not.toMatch(/<(script|img|link|style)\b|url\(/i)
  })

  test("has a template name of its own", () => {
    expect(new Set(all.map(({ template }) => template)).size).toBe(all.length)
  })
})

test("what somebody typed is text, never HTML", () => {
  const { html } = renderMail(MAILS.approveEmail({ link, newEmail }))
  expect(html).toContain("new&amp;&lt;b&gt;@example.com")
  expect(html).not.toContain("<b>@")
})

test("the link is a button, and there to copy", () => {
  const { html, text } = renderMail(MAILS.confirmEmail({ link }))
  const links = [...html.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)]
  expect(links.map(([, href]) => href)).toEqual([link, link])
  expect(links[1]?.[2]).toBe(link)
  expect(text).toContain(link)
})
