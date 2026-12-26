# ADR 0015: A module's third door: client.ts, for the screens of others

Status: accepted (DN-64; the owner chose it on 2026-12-25)

## Context

A module had two doors: `index.ts`, for the server, and `contract.ts`, for the types of its calls. The
screens of Leads, and of the eleven modules after it, need what foundation's screens already have: the
call to our server with its timeout and its words for a no, the answers kept to read offline, the
connection, the page that notices you are signed out, "This didn't load". It all runs in the browser.
`index.ts` can't hold it: it brings the database along. `contract.ts` can't either: it holds schemas
only, and the server reads it too.

## Options

1. **A third door, `client.ts`.** Nothing moves; one file says what is shared. **Chosen.**
2. **The routes hand the helpers over.** No new rule, but every screen of 13 modules carries them
   along by hand, and forgets one.
3. **Move them to `src/lib`.** They know the sign-in, the error reports and foundation's own
   procedures, so half of foundation would move along.

## How

- **`src/modules/<id>/client.ts` is for screens only:** a module's `ui/`, the routes and the shared
  components. The server, a module's own logic and `src/lib` may not import it. dependency-cruiser
  refuses it, as it does every other file of another module. A `client.ts` itself may only hand out
  its module's `ui/`, so no server code can slip into the browser.
- **`apiOf<typeof contract>("leads", [...])`** makes the calls of one module, typed by its contract.
  Foundation's own `callApi` is made by the same function, so there is one way to our server.
- **The list in it names what may be kept to read offline**, by hand, as ADR 0013 asks. A name that is
  not in the contract is a type error, and so is `foundation` as the module: what of its answers may
  be kept (never the legal name or the account) is for its own list to say.
- **Everything that isn't on the list counts as a change**, a read too. So a page that reads something
  private, not to be kept, beside something kept shows neither without a connection. Leads has no such
  read. The first module that does adds a way to name them.
- **What another module keeps is one group, under its id** (`leads/lead/list`). A change of its own
  drops all of that module's kept answers, and nobody else's. Coarser than foundation's groups, which
  stay: a change of a lead shows on its page, in the list and in the counts, so nearly all of it
  would go anyway. Foundation's names stay as they were, without a prefix. A test sees to it that no
  module id is the name of one of foundation's groups.

## Consequences

- What `client.ts` exports is a promise to 13 modules: take little in, change it with care.
- The service worker keeps 40 answers in all, for every module together (`src/sw-kept.ts`). A module
  that keeps many pushes out the others' oldest.
- A change in one module that shows in another's kept answers doesn't drop those. No module has that
  yet. The first that does needs a way to name the others.
