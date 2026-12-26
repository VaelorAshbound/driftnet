import { vi } from "vite-plus/test"
import { leadNotes, leads } from "#/modules/leads/schema.ts"
import { addLead } from "#/modules/leads/ui/add/add-lead.ts"
import { useLeadsPage } from "./leads-page.ts"

/** The sheet "Add a lead", open, with our real procedures (DN-71). */
export function useAddLead() {
  const openPage = useLeadsPage()

  return async function open(...made: Parameters<typeof openPage>) {
    const all = await openPage(...made)
    const again = vi.fn<() => void>()
    const find = vi.fn<(words: string) => void>()
    let hasWords = () => false
    let isCarried = false
    const sheet = addLead({
      api: all.api,
      say: all.say,
      again,
      find,
      stays: (has, how) => {
        hasWords = has
        isCarried = how?.onEveryScreen === true
        return () => (hasWords = () => false)
      },
    })
    const stop = sheet.watch(all.host)
    const opened = vi.fn<(leadId: string) => void>()
    sheet.opensWith(opened)
    sheet.open()
    return {
      ...all,
      sheet,
      again,
      find,
      opened,
      stop,
      hasWords: () => hasWords(),
      isCarried: () => isCarried,
      names: async () =>
        (await all.db.select().from(leads)).map(({ name }) => name),
      notes: async () =>
        (await all.db.select().from(leadNotes)).map(({ text }) => text),
      write: (what: string, note = "") => {
        sheet.type("what", what)
        sheet.type("note", note)
      },
    }
  }
}
