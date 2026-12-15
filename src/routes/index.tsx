import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/")({ component: Home })

// Placeholder until the shell (DN-14) replaces it with the approved design.
function Home() {
  return (
    <main>
      {/* The heading keeps a top margin bigger than the body's 8px, so
          e2e/safe-area.spec.ts can see the two merge (Tailwind's base styles
          set heading margins to 0). */}
      <h1 className="mt-6 text-title">Driftnet</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Foundation scaffold.
      </p>
    </main>
  )
}
