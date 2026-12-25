import type { NotificationKind, PushView } from "../../contract"

/** What can be turned off, in the order the screen shows it. */
export const KINDS: readonly {
  kind: NotificationKind
  title: string
  hint: string
}[] = [
  {
    kind: "drafts-ready",
    title: "Drafts to approve",
    hint: "Like “3 drafts are ready”.",
  },
  {
    kind: "reply-received",
    title: "Replies",
    hint: "Like “2 new replies”. Never from whom: the app shows that.",
  },
  {
    kind: "payment-received",
    title: "Payments",
    hint: "Like “A payment came in”. Comes through quiet hours.",
  },
  {
    kind: "job-failed",
    title: "Failed jobs",
    hint: "Like “A job failed”. Comes through quiet hours.",
  },
  {
    kind: "system",
    title: "Driftnet itself",
    hint: "Like “80% of this month’s budget is used”.",
  },
]

export function quietLine({
  quietHours,
  quietUntil,
}: Pick<PushView, "quietHours" | "quietUntil">): string {
  if (!quietHours) return "Not set. Notifications come at any hour."
  const { start, end, timeZone } = quietHours
  if (quietUntil)
    return `Quiet until ${end}. What can wait arrives then, as one summary.`
  return `From ${start} to ${end}, ${timeZone.replaceAll("_", " ")} time. What can wait arrives afterwards, as one summary.`
}
