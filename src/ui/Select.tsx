import { signal, split, Text, token, View, type JSX } from "nsh";
import {
  Select as BaseSelect,
  type SelectEntry,
  type SelectGroup,
  type SelectItem,
  type SelectProps as BaseSelectProps,
} from "nsh/base";

export type { SelectEntry, SelectGroup, SelectItem };

export type SelectSize = "sm" | "md";

export interface SelectProps extends BaseSelectProps {
  /** Marks the trigger as invalid for visual styling and screen readers. */
  invalid?: boolean;
  /** Trigger height and text size. */
  size?: SelectSize;
  /** Additional classes applied to the default trigger view. */
  triggerClass?: string;
}

const TRIGGER_SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "h-8 px-2.5 text-xs",
  md: "h-9 px-3 text-sm",
};

/** Dropdown select wrapping native `nsh/base` `Select`. */
export function Select(props: SelectProps): JSX.Element {
  const [local, rest] = split(props, [
    "invalid",
    "size",
    "triggerClass",
    "trigger",
    "items",
    "value",
    "defaultValue",
    "placeholder",
    "onChange",
    "class",
    "popupClass",
    "listClass",
    "itemClass",
    "itemStyle",
    "groupClass",
    "searchClass",
    "clearButton",
    "clearButtonClass",
    "clearButtonAccessibilityLabel",
    "empty",
  ]);

  const internalValue = signal<string | null>(local.defaultValue ?? null);
  const currentValue = () => (local.value !== undefined ? local.value : internalValue());
  const size = (): SelectSize => local.size ?? "md";

  const selectedItem = () => {
    const val = currentValue();
    if (val == null) return undefined;
    return local.items?.find((item) => item.value === val);
  };

  const defaultTriggerClass = () =>
    [
      "w-full flex-row items-center justify-between gap-2 rounded-(--radius) border bg-transparent transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 aria-expanded:border-ring disabled:opacity-50",
      TRIGGER_SIZE_CLASSES[size()],
      local.invalid ? "border-destructive" : "border-input",
      local.triggerClass,
    ]
      .filter(Boolean)
      .join(" ");

  const fallbackTrigger = (
    <View
      accessibilityState={local.invalid ? { invalid: true } : undefined}
      class={defaultTriggerClass()}
    >
      <Text
        class={`flex-1 line-clamp-1 ${local.size === "sm" ? "text-xs" : "text-sm"} ${
          selectedItem() ? "text-foreground" : "text-muted-foreground"
        }`}
      >
        {selectedItem()?.title ?? local.placeholder ?? "Select..."}
      </Text>
      <Text class="text-xs text-muted-foreground">▾</Text>
    </View>
  );

  return (
    <BaseSelect
      {...rest}
      items={local.items}
      value={local.value}
      defaultValue={local.defaultValue}
      placeholder={local.placeholder}
      class={["w-full", local.class].filter(Boolean).join(" ")}
      popupClass={[
        "rounded-(--radius) border border-border bg-popover p-1 shadow-md",
        local.popupClass,
      ]
        .filter(Boolean)
        .join(" ")}
      listClass={["gap-0.5", local.listClass].filter(Boolean).join(" ")}
      itemClass={[
        "group flex-row items-center rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent selected:bg-accent/70 disabled:opacity-50",
        local.itemClass,
      ]
        .filter(Boolean)
        .join(" ")}
      itemStyle={local.itemStyle ?? { color: token("popover-foreground"), fontSize: 14 }}
      groupClass={[
        "px-2.5 py-1 text-xs font-semibold text-muted-foreground",
        local.groupClass,
      ]
        .filter(Boolean)
        .join(" ")}
      searchClass={[
        "mb-1 h-8 rounded-sm border border-input bg-transparent px-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring",
        local.searchClass,
      ]
        .filter(Boolean)
        .join(" ")}
      clearButtonClass={[
        "items-center justify-center rounded-sm px-2 py-1 hover:bg-accent disabled:opacity-50",
        local.clearButtonClass,
      ]
        .filter(Boolean)
        .join(" ")}
      clearButton={local.clearButton ?? <Text class="text-xs text-muted-foreground">×</Text>}
      clearButtonAccessibilityLabel={local.clearButtonAccessibilityLabel ?? "Clear selection"}
      empty={
        local.empty ?? (
          <View class="items-center py-4">
            <Text class="text-xs text-muted-foreground">No items found</Text>
          </View>
        )
      }
      trigger={local.trigger ?? fallbackTrigger}
      onChange={(event) => {
        if (local.value === undefined) {
          internalValue.set(event.value);
        }
        local.onChange?.(event);
      }}
    />
  );
}
