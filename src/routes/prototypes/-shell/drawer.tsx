// shadcn/ui's Drawer (base flavour), the same parts on the same primitive:
// Base UI's Drawer, which brings swipe to dismiss, focus trap, scroll lock,
// the inert page and focus return. shadcn styles it with Tailwind, which
// this prototype doesn't have yet, so stage.css styles the same parts
// (.s-drawer-*, after shadcn's classes). DN-13 installs shadcn itself with
// `shadcn add drawer`; the call sites keep the same names.
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { createContext, use, type ComponentProps, type RefObject } from "react"

type ClassName = { className?: string }

/** As in shadcn: the root says whether the popup shows a swipe handle. */
const HandleContext = createContext(false)

export function Drawer({
  showSwipeHandle = false,
  ...props
}: DrawerPrimitive.Root.Props & { showSwipeHandle?: boolean }) {
  return (
    <HandleContext value={showSwipeHandle}>
      <DrawerPrimitive.Root data-slot="drawer" {...props} />
    </HandleContext>
  )
}

export function DrawerClose(
  props: Omit<DrawerPrimitive.Close.Props, "className"> & ClassName
) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />
}

/** Sits beside Content, not in it: Base UI lets a mouse select text in
 *  Content, so only the handle answers a mouse drag. */
export function DrawerSwipeHandle() {
  return (
    <div
      data-slot="drawer-swipe-handle"
      className="s-drawer-handle"
      aria-hidden="true"
    />
  )
}

export function DrawerContent({
  className,
  container,
  children,
  ...props
}: Omit<DrawerPrimitive.Popup.Props, "className"> &
  ClassName & {
    /** Where the portal mounts: inside the themed wall, so the popup
     *  inherits its colour scheme and tokens. */
    container?: RefObject<HTMLElement | null>
  }) {
  const showSwipeHandle = use(HandleContext)
  return (
    <DrawerPrimitive.Portal container={container}>
      <DrawerPrimitive.Backdrop
        data-slot="drawer-overlay"
        className="s-drawer-overlay"
      />
      <DrawerPrimitive.Viewport
        data-slot="drawer-viewport"
        className="s-drawer-viewport"
      >
        <DrawerPrimitive.Popup
          data-slot="drawer-popup"
          className={`s-drawer-popup ${className ?? ""}`}
          {...props}
        >
          {showSwipeHandle ? <DrawerSwipeHandle /> : null}
          <DrawerPrimitive.Content
            data-slot="drawer-content"
            className="s-drawer-content"
          >
            {children}
          </DrawerPrimitive.Content>
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPrimitive.Portal>
  )
}

export function DrawerTitle(
  props: Omit<DrawerPrimitive.Title.Props, "className"> & ClassName
) {
  return <DrawerPrimitive.Title data-slot="drawer-title" {...props} />
}

export function DrawerDescription(
  props: Omit<DrawerPrimitive.Description.Props, "className"> & ClassName
) {
  return (
    <DrawerPrimitive.Description data-slot="drawer-description" {...props} />
  )
}

/** Keeps the focused field above a phone's software keyboard. */
export function DrawerKeyboard(props: ComponentProps<"div">) {
  return <DrawerPrimitive.VirtualKeyboardProvider {...props} />
}
