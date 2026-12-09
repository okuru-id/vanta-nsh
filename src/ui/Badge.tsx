import { split, Text, View, type JSX, type ViewProps } from "nsh";

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

export interface BadgeProps extends ViewProps {
  /** Visual style variant. */
  variant?: BadgeVariant;
  /** Optional text label when no custom children are provided. */
  label?: string;
  /** Additional classes applied to the generated text node. */
  textClass?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "border-transparent bg-primary",
  secondary: "border-transparent bg-secondary",
  destructive: "border-transparent bg-destructive",
  outline: "border-border bg-transparent",
};

const VARIANT_TEXT_CLASSES: Record<BadgeVariant, string> = {
  default: "text-primary-foreground",
  secondary: "text-secondary-foreground",
  destructive: "text-white",
  outline: "text-foreground",
};

function isTextChild(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number";
}

/** Compact status pill built from `View` and `Text`. */
export function Badge(props: BadgeProps): JSX.Element {
  const [local, rest] = split(props, [
    "variant",
    "label",
    "textClass",
    "class",
    "children",
    "accessibilityLabel",
  ]);

  const variant = (): BadgeVariant => local.variant ?? "default";

  const rootClass = () =>
    [
      "flex-row items-center justify-center self-start gap-1 rounded-full border px-2 py-0.5",
      VARIANT_CLASSES[variant()],
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const labelClass = () =>
    ["text-xs font-medium", VARIANT_TEXT_CLASSES[variant()], local.textClass]
      .filter(Boolean)
      .join(" ");

  return (
    <View
      {...rest}
      accessibilityLabel={local.accessibilityLabel}
      class={rootClass()}
    >
      {local.label !== undefined ? (
        <Text class={labelClass()}>{local.label}</Text>
      ) : isTextChild(local.children) ? (
        <Text class={labelClass()}>{local.children}</Text>
      ) : (
        local.children
      )}
    </View>
  );
}
