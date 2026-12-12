import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/")({ component: Home })

// Placeholder until the shell (DN-14) replaces it with the approved design.
function Home() {
  return (
    <main>
      <h1>Driftnet</h1>
      <p>Foundation scaffold.</p>
    </main>
  )
}
