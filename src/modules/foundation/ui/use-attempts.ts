import { useEffect, useState, useSyncExternalStore } from "react"
import type { attempts } from "./attempts"

type Flow<State> = Pick<ReturnType<typeof attempts>, "watch" | "subscribe"> & {
  state: () => State
}

/** What attempts.ts remembers, for as long as the page is there. */
export function useAttempts<State, F extends Flow<State>>(
  start: () => F & Flow<State>
) {
  const [flow] = useState(start)
  const state = useSyncExternalStore(flow.subscribe, flow.state, flow.state)
  useEffect(() => flow.watch(window), [flow])
  return { flow, state }
}
