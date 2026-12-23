# ADR 0004: Screens slide themselves, not as a view transition

Status: accepted (DN-14 T7b, 2026-12-23)

## Context

The owner wants going deeper (Today → More → Jobs) to feel like Instagram: the new page
comes in from the right over the old one, which gives way by a tenth. Our pages have no
background of their own. They are glass over a wallpaper that stands still, so the old page
has to end exactly where the new one begins, and the glass has to keep its blur on the way.

## Options

1. **The browser's view transitions**, which TanStack Router can start by itself
   (`defaultViewTransition`, with `types` for the direction). Little code. But the browser
   moves pictures of the two pages, and an element in a transition is a backdrop root (CSS
   View Transitions 1): glass inside it has nothing behind it to blur. Tried on the built
   app and stopped half way: the cards turn clear, the wallpaper shows sharp through them,
   and the text of both pages lies on top of each other. A blur on the moving pictures
   would be a rectangle, not our round cards.
2. **The pages move themselves.** Chosen. The old screen is copied when React takes it
   away, put in a window of its own over the page, and both move with the Web Animations
   API (`translate` only). `src/components/shell/slide.ts`.
3. **A motion library.** Keeps the old page alive in React for its exit. It costs 5 to 35 kB
   of the 160 kB a page may weigh, for one movement.

## Consequences

- Nothing that makes a backdrop root may sit around the cards while they move: no
  `opacity`, `filter`, `clip-path`, `mask`, or `will-change` for them. The cut is an
  `overflow` box that moves with the edge, its content moving the other way.
- The new page is the real one from the first frame: taps, focus and scroll work at once.
- The old page is a copy: what someone typed in it, or a playing video, isn't in it. It is
  on the screen for 0.45 seconds at most, `inert` and hidden from screen readers.
- The direction comes from the addresses (`isUnder`): a page is under another when its path
  is, and a tab is under nothing. A new page gets the slide by its place in the URL.
- Today is above More, but its tab is still a tab: the tab bar marks the place it opens in
  the history (`state.tab`), and a step to or from a marked place is instant.
- A swipe from the phone's edge plays the slide after the finger lifts: the page only hears
  of it then. If the browser shows its own slide (`NavigateEvent.hasUAVisualTransition`),
  ours stays out.
