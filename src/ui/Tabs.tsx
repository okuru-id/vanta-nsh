import {
  context,
  signal,
  split,
  Text,
  View,
  type Accessor,
  type JSX,
  type ViewProps,
} from "nsh";
import {
  Tab as BaseTab,
  Tabs as BaseTabs,
  type Axis,
  type TabProps as BaseTabProps,
  type TabsProps as BaseTabsProps,
} from "nsh/base";

interface TabsContextValue {
  value: Accessor<string>;
  select: (value: string) => void;
  orientation: Accessor<Axis>;
}

const TabsContext = context<TabsContextValue | undefined>(undefined);

export interface TabsProps extends ViewProps {
  /** Controlled active tab value. */
  value?: string;
  /** Initial active tab value when uncontrolled. */
  defaultValue?: string;
  /** Called when the active tab changes. */
  onValueChange?: (value: string) => void;
  /** Layout direction of the tab list. */
  orientation?: Axis;
}

export interface TabsListProps extends BaseTabsProps {}

export interface TabsTriggerProps extends Omit<BaseTabProps, "selected"> {
  /** Unique identifier matching a `TabsContent` panel. */
  value: string;
  /** Optional explicit selected state when used outside `Tabs`. */
  selected?: boolean;
  /** Optional text label when no custom children are provided. */
  label?: string;
  /** Additional classes applied to the generated text node. */
  textClass?: string;
}

export interface TabsContentProps extends ViewProps {
  /** Identifier matching a `TabsTrigger` value. */
  value: string;
  /** Optional explicit visibility when used outside `Tabs`. */
  active?: boolean;
}

function isTextChild(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number";
}

/** Root container coordinating active tab state across `TabsList` and `TabsContent`. */
export function Tabs(props: TabsProps): JSX.Element {
  const [local, rest] = split(props, [
    "value",
    "defaultValue",
    "onValueChange",
    "orientation",
    "class",
    "children",
  ]);

  const internalValue = signal(local.defaultValue ?? "");
  const activeValue = () => (local.value !== undefined ? local.value : internalValue());
  const orientation = (): Axis => local.orientation ?? "horizontal";

  const select = (next: string) => {
    if (local.value === undefined) {
      internalValue.set(next);
    }
    local.onValueChange?.(next);
  };

  return (
    <TabsContext.Provider value={{ value: activeValue, select, orientation }}>
      <View {...rest} class={["gap-3", local.class].filter(Boolean).join(" ")}>
        {local.children}
      </View>
    </TabsContext.Provider>
  );
}

/** Accessible tab list wrapping native `nsh/base` `Tabs`. */
export function TabsList(props: TabsListProps): JSX.Element {
  const ctx = TabsContext();
  const [local, rest] = split(props, ["orientation", "indicatorClass", "class"]);

  const orientation = (): Axis => local.orientation ?? ctx?.orientation() ?? "horizontal";

  const listClass = () =>
    [
      "items-center self-start rounded-lg bg-muted p-1",
      orientation() === "vertical" ? "flex-col" : "flex-row",
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const defaultIndicator = () =>
    orientation() === "vertical"
      ? "inset-x-1 rounded-md bg-background shadow-xs"
      : "inset-y-1 rounded-md bg-background shadow-xs";

  return (
    <BaseTabs
      {...rest}
      orientation={orientation()}
      indicatorClass={local.indicatorClass ?? defaultIndicator()}
      class={listClass()}
    />
  );
}

/** Individual tab button wrapping native `nsh/base` `Tab`. */
export function TabsTrigger(props: TabsTriggerProps): JSX.Element {
  const ctx = TabsContext();
  const [local, rest] = split(props, [
    "value",
    "selected",
    "label",
    "textClass",
    "class",
    "children",
    "onPress",
    "accessibilityLabel",
  ]);

  const isSelected = () =>
    local.selected !== undefined ? local.selected : ctx?.value() === local.value;

  const triggerClass = () =>
    [
      "group flex-row items-center justify-center gap-1.5 rounded-md px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-50",
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const labelClass = () =>
    [
      "text-sm font-medium text-muted-foreground group-selected:text-foreground",
      local.textClass,
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <BaseTab
      {...rest}
      selected={isSelected()}
      accessibilityLabel={local.accessibilityLabel}
      onPress={() => {
        ctx?.select(local.value);
        local.onPress?.();
      }}
      class={triggerClass()}
    >
      {local.label !== undefined ? (
        <Text class={labelClass()}>{local.label}</Text>
      ) : isTextChild(local.children) ? (
        <Text class={labelClass()}>{local.children}</Text>
      ) : (
        local.children
      )}
    </BaseTab>
  );
}

/** Content panel shown when its `value` matches the active tab. */
export function TabsContent(props: TabsContentProps): JSX.Element {
  const ctx = TabsContext();
  const [local, rest] = split(props, ["value", "active", "role", "class", "children"]);

  const isActive = () =>
    local.active !== undefined ? local.active : ctx?.value() === local.value;

  return (
    <If when={isActive()}>
      <View {...rest} role={local.role ?? "tabpanel"} class={local.class}>
        {local.children}
      </View>
    </If>
  );
}
