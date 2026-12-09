import { computed, signal, split, Text, View, type JSX, type ViewRef } from "nsh";
import { Combobox, type SelectEntry, type SelectItem } from "nsh/base";
import { t } from "./i18n";

const NONE_VALUE = "\u0000none";

export interface GroupPickerProps {
  /** Existing group names available for selection. */
  groups: readonly string[];
  /** Controlled selected group name; empty string means no group. */
  value?: string;
  /** Initial group name when uncontrolled. */
  defaultValue?: string;
  /** Called when the user selects, creates, or clears the group. */
  onChange?: (group: string) => void;
  /** Optional placeholder shown when no group is set. */
  placeholder?: string;
  /** Disables interaction when true. */
  disabled?: boolean;
  /** Marks the control as invalid for validation styling and screen readers. */
  invalid?: boolean;
  /** Accessible label read by screen readers. */
  accessibilityLabel?: string;
  /** Element describing validation or help text for screen readers. */
  accessibilityDescribedBy?: ViewRef | null;
  /** Identifier for UI tests. */
  testID?: string;
  /** Additional classes for the combobox root container. */
  class?: string;
}

/** Searchable group selector that lets users pick an existing group, clear it, or create a new one. */
export function GroupPicker(props: GroupPickerProps): JSX.Element {
  const [local] = split(props, [
    "groups",
    "value",
    "defaultValue",
    "onChange",
    "placeholder",
    "disabled",
    "invalid",
    "accessibilityLabel",
    "accessibilityDescribedBy",
    "testID",
    "class",
  ]);

  const internalValue = signal(local.defaultValue ?? "");
  const query = signal("");

  const currentValue = () => (local.value !== undefined ? local.value : internalValue());
  const trimmedQuery = () => query().trim();

  const existingOptions = computed(() => {
    const current = currentValue();
    const unique: string[] = [];
    if (current && !local.groups.includes(current)) {
      unique.push(current);
    }
    for (const g of local.groups) {
      if (g && !unique.includes(g)) {
        unique.push(g);
      }
    }
    return unique;
  });

  const isNewGroup = computed(() => {
    const typed = trimmedQuery();
    if (!typed) return false;
    const lower = typed.toLowerCase();
    return !existingOptions().some((g) => g.toLowerCase() === lower);
  });

  const items = computed<SelectItem[]>(() => {
    const list: SelectItem[] = [];
    const typed = trimmedQuery();
    if (isNewGroup()) {
      list.push({ value: typed, title: typed });
    }
    for (const g of existingOptions()) {
      list.push({ value: g, title: g });
    }
    list.push({ value: NONE_VALUE, title: t("group.none") });
    return list;
  });

  const commitValue = (next: string) => {
    const resolved = next === NONE_VALUE ? "" : next;
    if (local.value === undefined) {
      internalValue.set(resolved);
    }
    local.onChange?.(resolved);
  };

  return (
    <Combobox
      testID={local.testID}
      items={items()}
      value={currentValue() ? [currentValue()] : []}
      query={query()}
      cleanable={Boolean(currentValue())}
      disabled={local.disabled}
      placeholder={currentValue() || local.placeholder || t("group.search_or_create")}
      accessibilityLabel={local.accessibilityLabel ?? t("group.label")}
      accessibilityDescribedBy={local.accessibilityDescribedBy}
      accessibilityState={local.invalid ? { invalid: true } : undefined}
      onQueryChange={(event) => query.set(event.query)}
      onOpenChange={(event) => {
        if (!event.open) {
          query.set("");
        }
      }}
      onChange={(event) => {
        const picked = event.value[0] ?? "";
        commitValue(picked);
        query.set("");
      }}
      class={[
        "h-9 w-full flex-row items-center gap-2 rounded-(--radius) border bg-transparent px-3 transition-colors focus-within:border-ring focus-within:outline-2 focus-within:outline-ring/30 disabled:opacity-50",
        local.invalid ? "border-destructive" : "border-input",
        local.class,
      ]
        .filter(Boolean)
        .join(" ")}
      prefix={<Text class="text-xs text-muted-foreground">📁</Text>}
      inputClass="h-full flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground"
      clearButton={<Text class="text-xs text-muted-foreground">×</Text>}
      clearButtonClass="items-center justify-center rounded-sm px-1.5 py-0.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      clearButtonAccessibilityLabel={t("group.clear")}
      triggerButton={<Text class="text-xs text-muted-foreground">▾</Text>}
      popupClass="min-w-56 rounded-(--radius) border border-border bg-popover p-1 shadow-md"
      listClass="max-h-64 gap-0.5"
      itemClass="group flex-row items-center gap-2 rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent selected:bg-accent/70 disabled:opacity-50"
      empty={
        <View class="items-center py-4">
          <Text class="text-xs text-muted-foreground">{t("group.empty")}</Text>
        </View>
      }
      renderItem={(entry: SelectEntry) => {
        if (entry.value === NONE_VALUE) {
          return (
            <View class="flex-1 flex-row items-center justify-between gap-2">
              <Text class="text-sm text-muted-foreground">{t("group.none")}</Text>
              <If when={!currentValue()}>
                <Text class="text-xs font-semibold text-foreground">✓</Text>
              </If>
            </View>
          );
        }

        if (isNewGroup() && entry.value === trimmedQuery()) {
          return (
            <View class="flex-1 flex-row items-center gap-2">
              <Text class="text-xs font-bold text-primary">+</Text>
              <Text class="flex-1 text-sm text-popover-foreground">
                {t("group.create", { name: entry.title })}
              </Text>
            </View>
          );
        }

        return (
          <View class="flex-1 flex-row items-center justify-between gap-2">
            <Text class="flex-1 line-clamp-1 text-sm text-popover-foreground">
              {entry.title}
            </Text>
            <If when={currentValue() === entry.value}>
              <Text class="text-xs font-semibold text-foreground">✓</Text>
            </If>
          </View>
        );
      }}
    />
  );
}
