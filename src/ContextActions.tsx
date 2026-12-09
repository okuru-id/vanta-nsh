import {
  Image,
  signal,
  split,
  Text,
  token,
  View,
  type ImageAsset,
  type JSX,
} from "nsh";
import { ContextMenu, MenuItem, MenuSeparator, Submenu } from "nsh/base";

export type ContextIcon = ImageAsset | JSX.Element | (() => JSX.Element);

export interface ContextMenuItem {
  /** Text displayed for the menu item. */
  label: string;
  /** Optional leading icon asset or custom JSX element. */
  icon?: ContextIcon;
  /** Optional shortcut hint displayed on the trailing edge. */
  shortcut?: string;
  /** Prevents selection and dims the item when true. */
  disabled?: boolean;
  /** Marks the action as destructive (for example Delete). */
  destructive?: boolean;
  /** Optional checked state for toggleable menu items. */
  checked?: boolean;
  /** Action invoked when the item is selected. */
  action?: () => unknown;
  /** Nested menu entries; when present, the item opens a submenu. */
  children?: readonly ContextMenuEntry[];
}

/** `"-"` renders a horizontal divider between menu groups. */
export type ContextMenuEntry = ContextMenuItem | "-";

export interface ContextActionsProps {
  /** Lazily builds menu entries each time the context menu opens. */
  items: () => readonly ContextMenuEntry[];
  /** Disables opening the context menu when true. */
  disabled?: boolean;
  /** Gap between the pointer and popup menu in points. */
  offset?: number;
  /** Safe-area margin around the popup in points. */
  margin?: number;
  /** Additional classes for the popup surface. */
  popupClass?: string;
  /** Additional classes for the trigger wrapper view. */
  class?: string;
  /** Accessible label for the trigger wrapper when needed. */
  accessibilityLabel?: string;
  /** Identifier for UI tests. */
  testID?: string;
  /** Target element(s) wrapped by the context menu trigger. */
  children?: JSX.Element;
}

function isImageAsset(value: unknown): value is ImageAsset {
  return typeof value === "object" && value !== null && "url" in value && "size" in value;
}

function renderEntryIcon(icon: ContextIcon | undefined, destructive?: boolean): JSX.Element {
  if (!icon) return null;
  if (typeof icon === "function") return icon();
  if (isImageAsset(icon)) {
    return (
      <Image
        src={icon}
        accessibilityElementsHidden={true}
        class="size-3.5 shrink-0"
        style={{ tintColor: destructive ? token("destructive") : token("muted-foreground") }}
      />
    );
  }
  return icon;
}

const POPUP_CLASS =
  "min-w-52 rounded-lg border border-border bg-popover p-1 shadow-md";

const ITEM_CLASS =
  "group flex-row items-center gap-2 rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent disabled:opacity-50 data-destructive:hover:bg-destructive/10 data-destructive:focus:bg-destructive/10";

function renderEntries(entries: readonly ContextMenuEntry[]): JSX.Element {
  return entries.map((entry) => {
    if (entry === "-") {
      return <MenuSeparator class="my-1 h-px bg-border" />;
    }

    if (entry.children && entry.children.length > 0) {
      return (
        <Submenu
          disabled={entry.disabled}
          trigger={
            <View class={ITEM_CLASS}>
              {renderEntryIcon(entry.icon, entry.destructive)}
              <Text class="flex-1 text-sm text-popover-foreground">{entry.label}</Text>
              <Text class="text-xs text-muted-foreground">›</Text>
            </View>
          }
        >
          {renderEntries(entry.children)}
        </Submenu>
      );
    }

    return (
      <MenuItem
        disabled={entry.disabled}
        destructive={entry.destructive}
        checked={entry.checked}
        indicator={
          entry.checked !== undefined ? (
            <Text class="w-3.5 text-xs font-semibold text-foreground group-checked:opacity-100 opacity-0">
              ✓
            </Text>
          ) : undefined
        }
        class={ITEM_CLASS}
        onSelect={() => {
          entry.action?.();
        }}
      >
        {renderEntryIcon(entry.icon, entry.destructive)}
        <Text
          class={
            entry.destructive
              ? "flex-1 text-sm text-destructive"
              : "flex-1 text-sm text-popover-foreground"
          }
        >
          {entry.label}
        </Text>
        <If when={Boolean(entry.shortcut)}>
          <Text class="ml-3 text-xs text-muted-foreground">{entry.shortcut}</Text>
        </If>
      </MenuItem>
    );
  });
}

/** Wraps content in an accessible right-click / keyboard context menu. */
export function ContextActions(props: ContextActionsProps): JSX.Element {
  const [local] = split(props, [
    "items",
    "disabled",
    "offset",
    "margin",
    "popupClass",
    "class",
    "accessibilityLabel",
    "testID",
    "children",
  ]);

  const open = signal(false);
  const entries = signal<readonly ContextMenuEntry[]>([]);

  const handleOpenChange = (event: { open: boolean }) => {
    if (event.open) {
      const next = local.items();
      entries.set(next);
      open.set(next.length > 0);
      return;
    }
    open.set(false);
  };

  return (
    <ContextMenu
      open={open()}
      disabled={local.disabled}
      offset={local.offset}
      margin={local.margin}
      popupClass={[POPUP_CLASS, local.popupClass].filter(Boolean).join(" ")}
      onOpenChange={handleOpenChange}
      trigger={
        <View
          testID={local.testID}
          accessibilityLabel={local.accessibilityLabel}
          class={local.class}
        >
          {local.children}
        </View>
      }
    >
      {() => renderEntries(entries())}
    </ContextMenu>
  );
}
