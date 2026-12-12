import { defineConfig } from "void/config"

export default defineConfig({
  // Neon Postgres (DN-5). Locally void/db connects with DATABASE_URL from
  // .env (dev branch, app role); deployed, through the HYPERDRIVE binding.
  database: "pg",
  worker: {
    compatibility_date: "2026-12-07",
    compatibility_flags: ["nodejs_compat"],
  },
  cloudflare: {
    name: "driftnet",
    // Hono answers /api/* in front of TanStack Start (src/server.ts).
    // Without this, Void uses Start's default entry and the file is ignored
    // (gotchas, "Void + TypeScript").
    main: "./src/server.ts",
    // The app lives only at app.runtimedrift.dev (a Workers custom domain:
    // Cloudflare makes the DNS record and certificate). No second address.
    // Declared before any secret exists so Void never has to guess them
    // (gotchas, "Cloudflare auth").
    routes: [{ pattern: "app.runtimedrift.dev", custom_domain: true }],
    workers_dev: false,
    preview_urls: false,
    // Pages render next to the database (Neon is in aws-us-east-1): a page
    // makes several queries, each a round trip. A region hint, not Smart
    // Placement: Smart needs traffic from many places to decide, and one
    // owner sends it from one. Static files are still served nearest.
    placement: { region: "aws:us-east-1" },
    // /leads, not /leads/: no redirect on every link (gotchas, "TanStack
    // Start prerender under Void").
    assets: { html_handling: "drop-trailing-slash" },
    // Workers Logs and traces (DN-20). Every request and trace is kept: the
    // volume is one owner's. Invocation logs are off because our own
    // foundation.request.completed line carries the same facts with the
    // request id. Trace spans store full inbound and outbound URLs, query
    // included (url.full, url.query), so no token or key ever goes in a URL
    // we build or link to: secrets travel in headers (AGENTS.md).
    observability: {
      enabled: true,
      logs: { enabled: true, head_sampling_rate: 1, invocation_logs: false },
      traces: { enabled: true, head_sampling_rate: 1 },
    },
    // main branch as the limited app role, caching off, TLS require
    // (scripts/neon-setup.ts). Migrations never run through it: app can't
    // create tables.
    hyperdrive: [
      { binding: "HYPERDRIVE", id: "f98abb5d1e5443d2bc8c684017a9d2a2" },
    ],
    // POST /api/client-errors: 10 reports a minute per client IP.
    ratelimits: [
      {
        name: "CLIENT_ERRORS_LIMITER",
        namespace_id: "7341",
        simple: { limit: 10, period: 60 },
      },
      // GET /api/health: 30 a minute per client IP, so nobody can keep
      // the database awake (DN-6). Uptime checks need one a minute.
      {
        name: "HEALTH_LIMITER",
        namespace_id: "7342",
        simple: { limit: 30, period: 60 },
      },
    ],
  },
})
