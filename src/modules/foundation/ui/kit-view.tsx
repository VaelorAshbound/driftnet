import {
  CaretRightIcon,
  GearSixIcon,
  KeyIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  TrashIcon,
  UsersThreeIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import type {
  ChangeEventHandler,
  ComponentProps,
  FormEventHandler,
  ReactNode,
} from "react"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "#/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog"
import { Badge } from "#/components/ui/badge"
import { Button } from "#/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card"
import { CodeInput } from "#/components/ui/code-input"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "#/components/ui/drawer"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty"
import { Input } from "#/components/ui/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "#/components/ui/item"
import { NativeSelect, NativeSelectOption } from "#/components/ui/native-select"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "#/components/ui/segmented-control"
import { Progress } from "#/components/ui/progress"
import { Separator } from "#/components/ui/separator"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import { Switch } from "#/components/ui/switch"
import { Textarea } from "#/components/ui/textarea"
import { Toaster, toast } from "#/components/ui/toast"
import { THEMES, type Theme } from "#/lib/theme"

// DN-13: the view of the dev-only /dev/kit page (src/routes/dev/kit.tsx
// holds its state): the controls built so far, every state, for the
// accessibility audit and the owner's phone check (checkpoint 2). T9 adds
// the components T7 and T8 bring. At most 6 glass cards (tokens.md, the
// glass budget). Fictional data only.

/** The code the page takes as right. */
export const KIT_CODE = "204816"

type Props = {
  theme: Theme
  onTheme: ChangeEventHandler<HTMLInputElement>
  /** The browser refused to store the theme, so it didn't change. */
  themeRefused: boolean
  solid: boolean
  onSolid: ChangeEventHandler<HTMLInputElement>
  codeError: string | undefined
  codeAccepted: boolean
  /** Counts the codes sent: the same error twice is announced twice. */
  codeAttempt: number
  /** The form with the field named `code` was sent. */
  onCode: FormEventHandler<HTMLFormElement>
}

// Checkpoint 2: "Same as the phone" read wrong on a laptop.
const THEME_NAMES: Record<Theme, string> = {
  system: "Auto",
  light: "Day",
  dark: "Night",
}

function Section(props: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{props.title}</h2>
        </CardTitle>
        <CardDescription>{props.description}</CardDescription>
      </CardHeader>
      <CardContent>{props.children}</CardContent>
    </Card>
  )
}

/** The page's title and its appearance share a card (the glass budget). */
function Appearance(props: Props) {
  return (
    <Card>
      <CardHeader>
        <h1 className="text-title">Component kit</h1>
        <CardDescription>
          Every component and state. This page exists only in development.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-heading">Appearance</h2>
          <p className="text-meta text-muted-foreground">
            Changes this whole page.
          </p>
        </div>
        <FieldGroup>
          <FieldSet
            id="kit-theme"
            aria-describedby={
              props.themeRefused ? "kit-theme-error" : undefined
            }
          >
            <FieldLegend variant="label">Theme</FieldLegend>
            <SegmentedControl>
              {THEMES.map((theme) => (
                <SegmentedControlItem
                  key={theme}
                  name="kit-theme"
                  value={theme}
                  checked={props.theme === theme}
                  onChange={props.onTheme}
                >
                  {THEME_NAMES[theme]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <FieldError id="kit-theme-error">
              {props.themeRefused &&
                "This browser doesn't let the page save a theme."}
            </FieldError>
          </FieldSet>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="kit-solid">Solid surfaces</FieldLabel>
              <FieldDescription id="kit-solid-hint">
                No see-through glass. Easier on the battery.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="kit-solid"
              aria-describedby="kit-solid-hint"
              checked={props.solid}
              onChange={props.onSolid}
            />
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  )
}

function TryTheCode(props: Props) {
  const error = props.codeError
  return (
    <Section
      title="Try the code field"
      description="Nothing is sent: the check runs on this page."
    >
      <form noValidate className="flex flex-col gap-4" onSubmit={props.onCode}>
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="kit-code">Code</FieldLabel>
          <CodeInput
            id="kit-code"
            name="code"
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? "kit-code-error kit-code-hint" : "kit-code-hint"
            }
          />
          <FieldDescription id="kit-code-hint">
            204 816 is right. Any other code is wrong.
          </FieldDescription>
          <FieldError key={props.codeAttempt} id="kit-code-error">
            {error}
          </FieldError>
        </Field>
        <Button type="submit">Check the code</Button>
        {/* There before the answer, so a screen reader announces it: not
            empty:hidden, which takes it out of the accessibility tree. */}
        <output className="text-meta empty:sr-only">
          {props.codeAccepted ? "Code accepted." : ""}
        </output>
      </form>
    </Section>
  )
}

const VARIANTS = [
  ["default", "Send draft"],
  ["outline", "Edit"],
  ["secondary", "Snooze"],
  ["ghost", "Skip"],
  ["destructive", "Delete lead"],
  ["link", "See the audit"],
] as const

function Buttons() {
  return (
    <Section title="Buttons and badges" description="Every look and size.">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {VARIANTS.map(([variant, label]) => (
            <Button key={variant} variant={variant}>
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm">Small</Button>
          <Button>
            <PaperPlaneTiltIcon data-icon="inline-start" aria-hidden="true" />
            With an icon
          </Button>
          <Button size="icon" aria-label="Add a lead">
            <PlusIcon aria-hidden="true" />
          </Button>
          <Button size="icon-sm" variant="outline" aria-label="Delete the note">
            <TrashIcon aria-hidden="true" />
          </Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>New</Badge>
          <Badge variant="secondary">Snoozed</Badge>
          <Badge variant="destructive">Bounced</Badge>
          <Badge variant="outline">Larkhaven</Badge>
        </div>
      </div>
    </Section>
  )
}

type ControlProps = Pick<
  ComponentProps<"input">,
  "id" | "disabled" | "aria-invalid" | "aria-describedby"
> & { filled: boolean }

const STATES = ["Empty", "Filled", "Invalid", "Disabled"] as const

/**
 * One control in its four states, its error read with it. The errors here are
 * examples, there from the start: no alert role, or all would be announced.
 */
function States(props: {
  legend: string
  id: string
  error: string
  draw: (control: ControlProps) => ReactNode
}) {
  return (
    <FieldSet>
      <FieldLegend>{props.legend}</FieldLegend>
      {STATES.map((state) => {
        const id = `${props.id}-${state.toLowerCase()}`
        const invalid = state === "Invalid"
        const disabled = state === "Disabled"
        return (
          <Field
            key={state}
            data-invalid={invalid || undefined}
            data-disabled={disabled || undefined}
          >
            <FieldLabel htmlFor={id}>{state}</FieldLabel>
            {props.draw({
              id,
              disabled,
              filled: state !== "Empty",
              "aria-invalid": invalid || undefined,
              "aria-describedby": invalid ? `${id}-error` : undefined,
            })}
            {invalid && (
              <FieldError id={`${id}-error`} role={undefined}>
                {props.error}
              </FieldError>
            )}
          </Field>
        )
      })}
    </FieldSet>
  )
}

function Fields() {
  return (
    <Section title="Fields" description="Each one empty, filled and so on.">
      <FieldGroup className="gap-8">
        <States
          legend="Text"
          id="kit-text"
          error="Enter a whole email address, like owner@example.com."
          draw={({ filled, ...control }) => (
            <Input
              {...control}
              placeholder="owner@example.com"
              defaultValue={filled ? "jordan.sample@example" : undefined}
            />
          )}
        />
        <States
          legend="Long text"
          id="kit-long"
          error="Keep the note under 200 characters."
          draw={({ filled, ...control }) => (
            <Textarea
              {...control}
              placeholder="What should the note say?"
              defaultValue={
                filled
                  ? "Their booking page takes 6 seconds on a phone."
                  : undefined
              }
            />
          )}
        />
        <States
          legend="Choice"
          id="kit-choice"
          error="Choose a stage."
          draw={({ filled, ...control }) => (
            <NativeSelect
              {...control}
              className="w-full"
              defaultValue={filled && !control["aria-invalid"] ? "won" : ""}
            >
              <NativeSelectOption value="">Choose a stage</NativeSelectOption>
              <NativeSelectOption value="new">New</NativeSelectOption>
              <NativeSelectOption value="won">Won</NativeSelectOption>
            </NativeSelect>
          )}
        />
      </FieldGroup>
    </Section>
  )
}

const SWITCHES = [
  ["off", "Push for replies", {}],
  ["on", "Morning digest", { defaultChecked: true }],
  ["invalid", "Outreach", { "aria-invalid": true }],
  ["disabled", "Auto-send", { disabled: true, defaultChecked: true }],
] as const

function Switches() {
  return (
    <FieldGroup>
      {SWITCHES.map(([state, label, control]) => {
        const id = `kit-switch-${state}`
        const invalid = state === "invalid"
        return (
          <Field
            key={state}
            orientation="horizontal"
            data-invalid={invalid || undefined}
            data-disabled={state === "disabled" || undefined}
          >
            <FieldContent>
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
              {invalid && (
                <FieldError id={`${id}-error`} role={undefined}>
                  Add a sending address first.
                </FieldError>
              )}
            </FieldContent>
            <Switch
              id={id}
              aria-describedby={invalid ? `${id}-error` : undefined}
              {...control}
            />
          </Field>
        )
      })}
    </FieldGroup>
  )
}

/** A lead row's two lines while it loads: four skeletons for two rows. */
function LoadingRow() {
  return (
    <Item>
      <ItemContent>
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-56" />
      </ItemContent>
    </Item>
  )
}

/** Long enough to press the action slot at 320px. */
const SLOW_SITE =
  "Their booking page takes 6 seconds on a phone, and the contact form drops the message on a slow connection."

/**
 * Leads that load again on a tap, for the screen reader check (audit A9):
 * the status is there from the first paint and changes its words. The
 * button keeps focus while it waits (Base UI's loading button): a native
 * disabled one would drop it to the page.
 */
function Leads() {
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState("")
  useEffect(() => {
    if (!loading) return
    const done = setTimeout(() => {
      setLoading(false)
      setStatus("Leads loaded.")
    }, 800)
    return () => clearTimeout(done)
  }, [loading])
  const loadAgain = () => {
    setLoading(true)
    setStatus("Loading leads")
  }
  return (
    <div className="flex flex-col gap-3">
      <ItemGroup id="kit-leads" aria-busy={loading} flush>
        {loading ? (
          <>
            <LoadingRow />
            <ItemSeparator />
            <LoadingRow />
          </>
        ) : (
          <>
            <Item>
              <ItemContent>
                <ItemTitle>Example Studio Ltd</ItemTitle>
                <ItemDescription>{SLOW_SITE}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button size="sm" variant="outline">
                  Snooze
                </Button>
              </ItemActions>
            </Item>
            <ItemSeparator />
            <Item>
              <ItemContent>
                <ItemTitle>Jordan Sample</ItemTitle>
                <ItemDescription>Larkhaven, audit score 42</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge>New</Badge>
              </ItemActions>
            </Item>
          </>
        )}
      </ItemGroup>
      <LoadingStatus>{status}</LoadingStatus>
      <Button
        variant="outline"
        disabled={loading}
        focusableWhenDisabled
        onClick={loadAgain}
      >
        Load again
      </Button>
    </div>
  )
}

function Rows() {
  return (
    <Section
      title="Rows and switches"
      description="Rows split by hairlines, loading and progress."
    >
      <div className="flex flex-col gap-6">
        <Switches />
        <Separator />
        <ItemGroup flush>
          <Item
            render={({ children, ...props }) => (
              <a href="#kit-leads" {...props}>
                {children}
              </a>
            )}
          >
            <ItemMedia variant="icon">
              <GearSixIcon aria-hidden="true" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Settings</ItemTitle>
              <ItemDescription>Identity, offers and sending</ItemDescription>
            </ItemContent>
            <ItemActions>
              <CaretRightIcon aria-hidden="true" className="size-4" />
            </ItemActions>
          </Item>
        </ItemGroup>
        <Separator />
        <Leads />
        <Separator />
        <div className="flex flex-col gap-2">
          <p id="kit-budget" className="text-label">
            Daily AI budget
          </p>
          <Progress
            aria-labelledby="kit-budget"
            aria-valuetext="$23.40 of $60"
            value={23.4}
            max={60}
          />
          <p className="text-meta text-muted-foreground">$23.40 of $60</p>
        </div>
        <p className="flex items-center gap-2">
          <Spinner />
          Checking the site of Example Studio Ltd
        </p>
      </div>
    </Section>
  )
}

/** The edit sheet of screens.md, Settings: the A1 Tab check runs on it. */
function EditOffer() {
  return (
    <Drawer>
      <DrawerTrigger render={<Button variant="outline" />}>
        Edit offer
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Edit offer</DrawerTitle>
          <DrawerDescription>
            The name and the price range drafts may quote.
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 py-3">
          <Field>
            <FieldLabel htmlFor="kit-offer-name">Name</FieldLabel>
            <Input id="kit-offer-name" defaultValue="Site speed audit" />
          </Field>
        </div>
        <DrawerFooter>
          <DrawerClose render={<Button />}>Save</DrawerClose>
          <DrawerClose render={<Button variant="outline" />}>
            Cancel
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

function RemovePasskey() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Remove passkey
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <KeyIcon aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
          <AlertDialogDescription>
            This phone can't sign in with it any more.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive">Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** One id: a second tap refreshes the toast, and Undo closes it. */
const OFFER_REMOVED = "kit-offer-removed"

const removeOffer = () =>
  toast.add({
    id: OFFER_REMOVED,
    title: "Offer removed.",
    actionProps: {
      children: "Undo",
      onClick: () => toast.close(OFFER_REMOVED),
    },
  })

/**
 * The alerts here are examples, there from the start: polite, or the page
 * would interrupt a screen reader as it opens.
 */
function Feedback() {
  return (
    <Section
      title="Feedback and overlays"
      description="Empty, offline, an error, and what opens over the page."
    >
      <div className="flex flex-col gap-4">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersThreeIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No leads yet</EmptyTitle>
            <EmptyDescription>
              Leads appear here after the first search, each morning at 06:00.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
        <Alert polite>
          <WifiSlashIcon aria-hidden="true" />
          <AlertTitle>Offline.</AlertTitle>
          <AlertDescription>
            Showing what was loaded at 14:05. Changes wait until you're back.
          </AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline">
              Try now
            </Button>
          </AlertAction>
        </Alert>
        <Alert polite variant="destructive">
          <WarningCircleIcon aria-hidden="true" />
          <AlertTitle>Leads didn't load</AlertTitle>
          <AlertDescription>The search service didn't answer.</AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <EditOffer />
          <RemovePasskey />
          <Button variant="secondary" onClick={removeOffer}>
            Remove offer
          </Button>
        </div>
      </div>
    </Section>
  )
}

export function KitView(props: Props) {
  return (
    <Toaster>
      <main className="mx-auto flex max-w-[600px] flex-col gap-4">
        <Appearance {...props} />
        <TryTheCode {...props} />
        <Buttons />
        <Fields />
        <Rows />
        <Feedback />
      </main>
    </Toaster>
  )
}
