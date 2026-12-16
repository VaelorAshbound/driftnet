/** Focus (tokens.md, States): the --ring outline over a solid band. */
export const focusRing =
  "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring-offset"

/**
 * Invalid: the --destructive edge, full strength in both themes (nova's half
 * strength measured 1.5:1 at night), and nova's ring, which goes while the
 * focus band shows.
 */
export const invalidRing =
  "aria-invalid:border-destructive aria-invalid:not-focus-visible:ring-3 aria-invalid:not-focus-visible:ring-destructive/20 dark:aria-invalid:not-focus-visible:ring-destructive/40"
