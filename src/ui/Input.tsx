import { split, type AccessibilityState, type JSX } from "nsh";
import { Input as BaseInput, type InputProps as BaseInputProps } from "nsh/base";

export type InputSize = "sm" | "md";

export interface InputProps extends BaseInputProps {
  /** Marks the field as invalid for visual styling and screen readers. */
  invalid?: boolean;
  /** Control height and text size. */
  size?: InputSize;
}

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-2.5 py-1 text-xs",
  md: "h-9 px-3 py-1.5 text-sm",
};

/** Single-line or multi-line text input wrapping native `nsh/base` `Input`. */
export function Input(props: InputProps): JSX.Element {
  const [local, rest] = split(props, [
    "invalid",
    "size",
    "class",
    "disabled",
    "accessibilityState",
  ]);

  const size = (): InputSize => local.size ?? "md";

  const rootClass = () =>
    [
      "w-full min-w-0 rounded-(--radius) border bg-transparent text-foreground placeholder:text-muted-foreground selection:bg-primary transition-colors disabled:opacity-50",
      SIZE_CLASSES[size()],
      local.invalid
        ? "border-destructive focus:border-destructive focus:outline-2 focus:outline-destructive/30"
        : "border-input focus:border-ring focus:outline-2 focus:outline-ring/30",
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const mergedAccessibilityState = (): AccessibilityState | undefined => {
    if (!local.accessibilityState && !local.invalid && !local.disabled) {
      return undefined;
    }
    return {
      ...local.accessibilityState,
      ...(local.invalid ? { invalid: true } : {}),
      ...(local.disabled ? { disabled: true } : {}),
    };
  };

  return (
    <BaseInput
      {...rest}
      disabled={local.disabled}
      accessibilityState={mergedAccessibilityState()}
      class={rootClass()}
    />
  );
}
