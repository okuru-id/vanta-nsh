import { signal, split, Text, View, type AccessibilityState, type JSX } from "nsh";
import { Button as BaseButton, Input as BaseInput, type InputProps as BaseInputProps } from "nsh/base";

export type PasswordInputSize = "sm" | "md";

export interface PasswordInputProps extends Omit<BaseInputProps, "masked"> {
  /** Marks the field as invalid for visual styling and screen readers. */
  invalid?: boolean;
  /** Control height and text size. */
  size?: PasswordInputSize;
  /** Controlled visibility state for the password text. */
  visible?: boolean;
  /** Initial visibility state when uncontrolled. */
  defaultVisible?: boolean;
  /** Called when the visibility toggle button changes state. */
  onVisibleChange?: (visible: boolean) => void;
  /** Text shown on the toggle button while hidden. */
  showLabel?: string;
  /** Text shown on the toggle button while visible. */
  hideLabel?: string;
  /** Screen reader label for the toggle button while hidden. */
  showAccessibilityLabel?: string;
  /** Screen reader label for the toggle button while visible. */
  hideAccessibilityLabel?: string;
  /** Classes applied to the inner input element. */
  inputClass?: string;
}

const CONTAINER_SIZE_CLASSES: Record<PasswordInputSize, string> = {
  sm: "h-8",
  md: "h-9",
};

const INPUT_SIZE_CLASSES: Record<PasswordInputSize, string> = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-3 py-1.5 text-sm",
};

/** Password field with a keyboard-accessible visibility toggle button. */
export function PasswordInput(props: PasswordInputProps): JSX.Element {
  const [local, rest] = split(props, [
    "invalid",
    "size",
    "visible",
    "defaultVisible",
    "onVisibleChange",
    "showLabel",
    "hideLabel",
    "showAccessibilityLabel",
    "hideAccessibilityLabel",
    "inputClass",
    "class",
    "disabled",
    "accessibilityState",
  ]);

  const internalVisible = signal(local.defaultVisible ?? false);
  const isVisible = () => (local.visible !== undefined ? local.visible : internalVisible());
  const size = (): PasswordInputSize => local.size ?? "md";

  const toggleVisible = () => {
    if (local.disabled) return;
    const next = !isVisible();
    if (local.visible === undefined) {
      internalVisible.set(next);
    }
    local.onVisibleChange?.(next);
  };

  const containerClass = () =>
    [
      "w-full min-w-0 flex-row items-center rounded-(--radius) border bg-transparent transition-colors",
      CONTAINER_SIZE_CLASSES[size()],
      local.invalid
        ? "border-destructive focus-within:border-destructive focus-within:outline-2 focus-within:outline-destructive/30"
        : "border-input focus-within:border-ring focus-within:outline-2 focus-within:outline-ring/30",
      local.disabled ? "opacity-50" : "",
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const inputClass = () =>
    [
      "h-full flex-1 min-w-0 bg-transparent text-foreground placeholder:text-muted-foreground selection:bg-primary",
      INPUT_SIZE_CLASSES[size()],
      local.inputClass,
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

  const toggleText = () => (isVisible() ? local.hideLabel ?? "Hide" : local.showLabel ?? "Show");
  const toggleA11yLabel = () =>
    isVisible()
      ? local.hideAccessibilityLabel ?? "Hide password"
      : local.showAccessibilityLabel ?? "Show password";

  return (
    <View class={containerClass()}>
      <BaseInput
        {...rest}
        masked={!isVisible()}
        disabled={local.disabled}
        accessibilityState={mergedAccessibilityState()}
        class={inputClass()}
      />
      <BaseButton
        disabled={local.disabled}
        accessibilityLabel={toggleA11yLabel()}
        accessibilityState={{ pressed: isVisible() }}
        tooltip={<Text class="text-xs text-popover-foreground">{toggleA11yLabel()}</Text>}
        onPress={toggleVisible}
        class="h-full items-center justify-center rounded-r-(--radius) px-2.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px] disabled:opacity-50"
      >
        <Text class="text-xs font-medium text-muted-foreground">{toggleText()}</Text>
      </BaseButton>
    </View>
  );
}
