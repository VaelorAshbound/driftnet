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
    // Beside Neon (aws-us-east-1): a page asks the database two to five times
    // in a row, and from far away each of those trips is a long one.
    // Not Smart Placement, which finds this place by itself only with steady
    // traffic from several places ("INSUFFICIENT_INVOCATIONS", 2026-12-25).
    // Static files are always served nearest.
    placement: { region: "aws:us-east-1" },
    // /leads, not /leads/, for prerendered pages. None exist yet (every page
    // is server-rendered), so this only matters once one is added (gotchas,
    // "TanStack Start prerender under Void").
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
    // Background jobs (DN-21, ADR 0011): `<Worker>-<file in queues/>`, which
    // is the name Void gives it when it deploys. Only then does it read the
    // file: `vp dev` and `vp preview` need it said here.
    queues: {
      producers: [{ binding: "QUEUE_JOBS", queue: "driftnet-jobs" }],
      consumers: [
        {
          queue: "driftnet-jobs",
          max_batch_size: 1,
          max_retries: 3,
          max_concurrency: 5,
          retry_delay: 30,
        },
      ],
    },
    // POST /api/client-errors: 10 reports a minute per client IP.
    ratelimits: [
      {
        name: "CLIENT_ERRORS_LIMITER",
        namespace_id: "7341",
        simple: { limit: 10, period: 60 },
      },
      // GET /api/health and /api/health/db: 30 a minute per client IP
      // (DN-6). Only /db touches the database, and only with the owner's
      // token; uptime monitors use /api/health.
      {
        name: "HEALTH_LIMITER",
        namespace_id: "7342",
        simple: { limit: 30, period: 60 },
      },
      // /api/auth/* (DN-17): 20 a minute per client IP, before the
      // database counts the tries (5 a minute, 10 for passkeys).
      {
        name: "SIGN_IN_LIMITER",
        namespace_id: "7344",
        simple: { limit: 20, period: 60 },
      },
      // POST /api/spike/push (DN-9): 10 a minute per client IP, checked
      // before the owner's token.
      {
        name: "PUSH_SPIKE_LIMITER",
        namespace_id: "7343",
        simple: { limit: 10, period: 60 },
      },
      // POST /api/csp-reports (DN-31): 10 a minute per client IP. One can
      // hold 20 reports.
      {
        name: "CSP_REPORTS_LIMITER",
        namespace_id: "7345",
        simple: { limit: 10, period: 60 },
      },
    ],
  },
})
