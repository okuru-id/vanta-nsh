import { split, Text, View, type JSX, type TextProps, type ViewProps } from "nsh";
import {
  Button as BaseButton,
  Dialog as BaseDialog,
  type ButtonProps as BaseButtonProps,
  type DialogChangeReason,
  type DialogProps as BaseDialogProps,
} from "nsh/base";

export type { DialogChangeReason };

export interface DialogProps extends BaseDialogProps {
  /** Optional title rendered inside a header at the top of the dialog. */
  title?: string;
  /** Optional description rendered below `title`. */
  description?: string;
  /** Shows a close button at the top-right corner. */
  showCloseButton?: boolean;
  /** Accessible label for the close button. */
  closeAccessibilityLabel?: string;
}

export interface DialogHeaderProps extends ViewProps {}
export interface DialogFooterProps extends ViewProps {}
export interface DialogTitleProps extends TextProps {}
export interface DialogDescriptionProps extends TextProps {}

export interface DialogCloseProps extends BaseButtonProps {
  /** Text shown inside the close button when no children are passed. */
  label?: string;
}

/** Modal dialog wrapping native `nsh/base` `Dialog`. */
export function Dialog(props: DialogProps): JSX.Element {
  const [local, rest] = split(props, [
    "title",
    "description",
    "showCloseButton",
    "closeAccessibilityLabel",
    "role",
    "accessibilityLabel",
    "accessibilityDescription",
    "class",
    "backdropClass",
    "onOpenChange",
    "onCancel",
    "children",
  ]);

  const handleCloseButton = () => {
    local.onCancel?.();
    local.onOpenChange?.({ open: false, reason: "cancel" });
  };

  return (
    <BaseDialog
      {...rest}
      role={local.role ?? "dialog"}
      accessibilityLabel={local.accessibilityLabel ?? local.title}
      accessibilityDescription={local.accessibilityDescription ?? local.description}
      onCancel={local.onCancel}
      onOpenChange={local.onOpenChange}
      backdropClass={["bg-black/50", local.backdropClass].filter(Boolean).join(" ")}
      class={[
        "relative w-[440px] max-w-[92%] gap-4 rounded-2xl border border-border bg-card p-6 shadow-lg",
        local.class,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <If when={local.title !== undefined || local.description !== undefined}>
        <DialogHeader>
          <If when={local.title !== undefined}>
            <DialogTitle>{local.title}</DialogTitle>
          </If>
          <If when={local.description !== undefined}>
            <DialogDescription>{local.description}</DialogDescription>
          </If>
        </DialogHeader>
      </If>
      {local.children}
      <If when={local.showCloseButton}>
        <DialogClose
          accessibilityLabel={local.closeAccessibilityLabel ?? "Close dialog"}
          onPress={handleCloseButton}
        />
      </If>
    </BaseDialog>
  );
}

/** Header container for `DialogTitle` and `DialogDescription`. */
export function DialogHeader(props: DialogHeaderProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View {...rest} class={["gap-1.5 pr-8", local.class].filter(Boolean).join(" ")}>
      {local.children}
    </View>
  );
}

/** Accessible heading for a dialog. */
export function DialogTitle(props: DialogTitleProps): JSX.Element {
  const [local, rest] = split(props, ["class", "role", "accessibilityLevel", "children"]);
  return (
    <Text
      {...rest}
      role={local.role ?? "header"}
      accessibilityLevel={local.accessibilityLevel ?? 2}
      class={["text-lg font-bold text-card-foreground", local.class].filter(Boolean).join(" ")}
    >
      {local.children}
    </Text>
  );
}

/** Supporting message text for a dialog. */
export function DialogDescription(props: DialogDescriptionProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <Text
      {...rest}
      class={["text-sm leading-relaxed text-muted-foreground", local.class]
        .filter(Boolean)
        .join(" ")}
    >
      {local.children}
    </Text>
  );
}

/** Footer row for dialog action buttons. */
export function DialogFooter(props: DialogFooterProps): JSX.Element {
  const [local, rest] = split(props, ["class", "children"]);
  return (
    <View
      {...rest}
      class={["mt-2 flex-row items-center justify-end gap-2", local.class].filter(Boolean).join(" ")}
    >
      {local.children}
    </View>
  );
}

/** Top-right icon button that closes a dialog. */
export function DialogClose(props: DialogCloseProps): JSX.Element {
  const [local, rest] = split(props, ["class", "label", "accessibilityLabel", "children"]);
  return (
    <BaseButton
      {...rest}
      accessibilityLabel={local.accessibilityLabel ?? local.label ?? "Close"}
      class={[
        "absolute right-3 top-3 size-8 items-center justify-center rounded-full hover:bg-accent active:bg-accent/80 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-50",
        local.class,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {local.children !== undefined ? (
        local.children
      ) : (
        <Text class="text-sm font-medium text-muted-foreground">{local.label ?? "×"}</Text>
      )}
    </BaseButton>
  );
}
