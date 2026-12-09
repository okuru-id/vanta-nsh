import { split, Text, View, type JSX, type TextProps, type ViewProps } from "nsh";

export interface CardProps extends ViewProps {}
export interface CardHeaderProps extends ViewProps {}
export interface CardTitleProps extends TextProps {}
export interface CardDescriptionProps extends TextProps {}
export interface CardActionProps extends ViewProps {}
export interface CardContentProps extends ViewProps {}
export interface CardFooterProps extends ViewProps {}

/** Surface container grouping related information and actions. */
export function Card(props: CardProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View
      {...rest}
      class={["gap-4 rounded-xl border border-border bg-card py-5 shadow-xs", local.class]
        .filter(Boolean)
        .join(" ")}
    >
      {local.children}
    </View>
  );
}

/** Header region of a `Card`. */
export function CardHeader(props: CardHeaderProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View {...rest} class={["gap-1.5 px-5", local.class].filter(Boolean).join(" ")}>
      {local.children}
    </View>
  );
}

/** Heading text of a `Card`. */
export function CardTitle(props: CardTitleProps): JSX.Element {
  const [local, rest] = split(props, ["class", "role", "accessibilityLevel", "children"]);
  return (
    <Text
      {...rest}
      role={local.role ?? "header"}
      accessibilityLevel={local.accessibilityLevel ?? 3}
      class={["text-base font-semibold text-card-foreground", local.class].filter(Boolean).join(" ")}
    >
      {local.children}
    </Text>
  );
}

/** Secondary description text of a `Card`. */
export function CardDescription(props: CardDescriptionProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <Text
      {...rest}
      class={["text-sm text-muted-foreground", local.class].filter(Boolean).join(" ")}
    >
      {local.children}
    </Text>
  );
}

/** Optional right-aligned action container inside a `CardHeader`. */
export function CardAction(props: CardActionProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View {...rest} class={["self-end", local.class].filter(Boolean).join(" ")}>
      {local.children}
    </View>
  );
}

/** Main body region of a `Card`. */
export function CardContent(props: CardContentProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View {...rest} class={["px-5", local.class].filter(Boolean).join(" ")}>
      {local.children}
    </View>
  );
}

/** Bottom action row of a `Card`. */
export function CardFooter(props: CardFooterProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View
      {...rest}
      class={["flex-row items-center gap-2 px-5", local.class].filter(Boolean).join(" ")}
    >
      {local.children}
    </View>
  );
}
