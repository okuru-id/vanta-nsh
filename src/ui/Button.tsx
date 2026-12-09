import { split, Text, type JSX } from "nsh";
import { Button as BaseButton, type ButtonProps as BaseButtonProps } from "nsh/base";

export type ButtonVariant = "default" | "outline" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends BaseButtonProps {
  /** Visual style variant. */
  variant?: ButtonVariant;
  /** Control height and horizontal padding. */
  size?: ButtonSize;
  /** Optional text label when no custom children are provided. */
  label?: string;
  /** Additional classes applied to the generated text node. */
  textClass?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: "border-transparent bg-primary hover:bg-primary/90 active:bg-primary/80",
  outline: "border-border bg-background hover:bg-accent active:bg-accent/80",
  ghost: "border-transparent bg-transparent hover:bg-accent active:bg-accent/80",
  destructive: "border-transparent bg-destructive hover:bg-destructive/90 active:bg-destructive/80",
};

const VARIANT_TEXT_CLASSES: Record<ButtonVariant, string> = {
  default: "text-primary-foreground",
  outline: "text-foreground group-hover:text-accent-foreground",
  ghost: "text-foreground group-hover:text-accent-foreground",
  destructive: "text-white",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3",
  md: "h-9 gap-2 px-4",
};

const SIZE_TEXT_CLASSES: Record<ButtonSize, string> = {
  sm: "text-xs font-medium",
  md: "text-sm font-medium",
};

function isTextChild(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number";
}

/** Accessible push button wrapping native `nsh/base` `Button`. */
export function Button(props: ButtonProps): JSX.Element {
  const [local, rest] = split(props, [
    "variant",
    "size",
    "label",
    "textClass",
    "class",
    "children",
    "accessibilityLabel",
  ]);

  const variant = (): ButtonVariant => local.variant ?? "default";
  const size = (): ButtonSize => local.size ?? "md";

  const rootClass = () =>
    [
      "group flex-row items-center justify-center rounded-(--radius) border transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-50",
      VARIANT_CLASSES[variant()],
      SIZE_CLASSES[size()],
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const labelClass = () =>
    [VARIANT_TEXT_CLASSES[variant()], SIZE_TEXT_CLASSES[size()], local.textClass]
      .filter(Boolean)
      .join(" ");

  return (
    <BaseButton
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
    </BaseButton>
  );
}
