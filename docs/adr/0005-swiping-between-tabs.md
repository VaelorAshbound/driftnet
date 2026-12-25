# ADR 0005: A swipe shows the next tab's own screen, and opens it when it lands

Status: accepted (DN-14 T7d, 2026-12-23)

## Context

The owner wants to swipe between the five tabs as in Instagram: the page follows the finger
with the next one beside it. Each tab is a route, and the router has one of them on the page
at a time. So something has to stand beside it before the router has opened it.

## Options

1. **Open the next tab when the swipe begins, go back when it is called off.** Always the real
   page. But the page you're on is gone from the first pixel: a swipe that goes back has lost
   what was typed in it, and has changed the address, the title, focus and the history on the
   way.
2. **All five tabs on the page, in a row that scrolls sideways.** The browser does the moving.
   But each tab then needs a scroller of its own, and the window's is what the top bar,
   pull to refresh and going back to where you were are built on. Five screens are loaded to
   see one.
3. **The next tab's screen in a layer beside this one, for as long as the finger is at it.**
   Chosen. When it has landed the router opens the tab, as for a tap, and the layer goes in the
   same commit. `src/components/shell/swipe.ts` (the finger), `tab-swipe.tsx` (the layer).
4. **A picture or copy of the tab as it was last.** Nothing to show the first time, and old
   news after that.

## Consequences

- **A tab's screen is also drawn outside its route.** It reads its data from the query cache
  (the route's loader fills it, and runs when the swipe begins), never with
  `Route.useLoaderData()` or another hook that needs its match. One that does shows nothing
  beside the finger; `e2e/swipe.spec.ts` fails for it.
- An effect in a tab's screen also runs when it is only looked at. What must happen when a
  tab is *opened* (marking replies as read) belongs to the route or to a control.
- The address, the title and focus change when the page has landed, up to 0.3 seconds after the
  finger lifts. A new touch in that time lands it at once.
- **The finger's first move waits for us**, on every page in the frame, before the browser may
  scroll. We need to be able to take a sideways one from it (`preventDefault`): left to the
  browser, with `touch-action: pan-y` only, a fast flick became a fling to it, and it swallowed the
  next tap for half a second. Ours takes 1 ms of that move with the processor at a quarter of its
  speed; a long task at that moment would hold up the scroll.
- Something inside a tab that takes a finger sideways itself keeps it: what scrolls sideways, a text
  field or slider (`input`), and what says so with `touch-action: none`.
- The next tab is only drawn once its code is here. Drawn before, React would hold it back for
  0.3 seconds, longer than a flick, and the router reloads the whole app when the code can't be
  had. The two tabs beside this one are asked for once the page is at rest, and when a finger
  comes down before that (DN-50: the first swipe was faster than their code). Not all five:
  no swipe needs the others next. A window left behind by an update no longer counts on a missing
  file to get the new version (docs/adr/0002, `catchUp`). While the code isn't here, a swipe comes back and the tab opens
  when it can, as after a tap.
- The layer is shown and hidden by `swipe.ts`, in the same frame as it is moved, never by React.
- What a swipe on an Approve card does, move the card or change the tab, is open. The owner
  decides it when that screen is built.
