// DN-13 T6: the look Input, Textarea, Native Select and the code input
// share (tokens.md, Colour and States). The fill is --field, not nova's
// see-through or bg-input (`--input` is an edge, not a fill); the edge is
// --input (3:1); text is the body type at every width (nova drops to
// 14px from md); focus is the outline over a solid band, and nova's
// invalid ring is dropped while focused, as on Button.
export const fieldControl = [
  "w-full min-w-0 rounded-lg border border-input bg-field text-body text-foreground outline-none placeholder:text-muted-foreground",
  "transition-[color,background-color,border-color] ease-[ease]",
  "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring-offset",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "aria-invalid:border-destructive aria-invalid:not-focus-visible:ring-3 aria-invalid:not-focus-visible:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:not-focus-visible:ring-destructive/40",
  "contrast-more:border-2 contrast-more:border-foreground contrast-more:aria-invalid:border-destructive",
].join(" ")
