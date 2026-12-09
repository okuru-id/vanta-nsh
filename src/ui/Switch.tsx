import { split, Text, type JSX } from "nsh";
import { Switch as BaseSwitch, type SwitchProps as BaseSwitchProps } from "nsh/base";

export interface SwitchProps extends BaseSwitchProps {
  /** Optional text label displayed next to the switch track. */
  label?: string;
  /** Additional classes for the label text. */
  labelClass?: string;
}

/** Accessible binary switch wrapping native `nsh/base` `Switch`. */
export function Switch(props: SwitchProps): JSX.Element {
  const [local, rest] = split(props, [
    "label",
    "labelClass",
    "class",
    "trackClass",
    "thumbClass",
    "children",
    "hitSlop",
    "accessibilityLabel",
  ]);

  const rootClass = () =>
    [
      "flex-row items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-50",
      local.class,
    ]
      .filter(Boolean)
      .join(" ");

  const trackClass = () =>
    [
      "h-5 w-9 flex-row items-center rounded-full border border-transparent bg-input p-0.5 transition-colors checked:bg-primary disabled:opacity-50",
      local.trackClass,
    ]
      .filter(Boolean)
      .join(" ");

  const thumbClass = () =>
    [
      "size-4 rounded-full bg-background shadow-xs transition-transform checked:translate-x-4 checked:bg-primary-foreground",
      local.thumbClass,
    ]
      .filter(Boolean)
      .join(" ");

  const labelTextClass = () =>
    ["text-sm text-foreground", local.labelClass].filter(Boolean).join(" ");

  const hasContent = () => local.label !== undefined || local.children !== undefined;

  return (
    <BaseSwitch
      {...rest}
      hitSlop={local.hitSlop ?? (hasContent() ? undefined : 4)}
      accessibilityLabel={local.accessibilityLabel}
      class={rootClass()}
      trackClass={trackClass()}
      thumbClass={thumbClass()}
    >
      {local.children !== undefined ? (
        local.children
      ) : local.label !== undefined ? (
        <Text class={labelTextClass()}>{local.label}</Text>
      ) : null}
    </BaseSwitch>
  );
}
