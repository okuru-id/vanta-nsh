import { effect, split, type JSX, type ViewRef } from "nsh";
import { Button } from "./Button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./Dialog";

export interface ConfirmDialogProps {
  /** Whether the confirmation dialog is shown. */
  open: boolean;
  /** Dialog heading. */
  title: string;
  /** Optional explanatory text. */
  description?: string;
  /** Confirm button label. */
  confirmLabel?: string;
  /** Cancel button label. */
  cancelLabel?: string;
  /** Uses destructive styling on the confirm button when true. */
  destructive?: boolean;
  /** Disables actions and shows busy state while confirming. */
  busy?: boolean;
  /** Allows closing by pressing the backdrop (defaults to true). */
  closeOnBackdropPress?: boolean;
  /** Allows closing with Escape or Back (defaults to true). */
  closeOnEscape?: boolean;
  /** Identifier for UI tests. */
  testID?: string;
  /** Additional classes for the dialog panel. */
  class?: string;
  /** Called when the user confirms the action. */
  onConfirm: () => void;
  /** Called when the user cancels or dismisses the dialog. */
  onCancel: () => void;
}

/** Confirmation alert dialog that defaults keyboard focus to the cancel button. */
export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  const [local] = split(props, [
    "open",
    "title",
    "description",
    "confirmLabel",
    "cancelLabel",
    "destructive",
    "busy",
    "closeOnBackdropPress",
    "closeOnEscape",
    "testID",
    "class",
    "onConfirm",
    "onCancel",
  ]);

  let cancelButton: ViewRef | undefined;

  effect(() => {
    if (local.open) {
      queueMicrotask(() => cancelButton?.focus());
    }
  });

  return (
    <Dialog
      open={local.open}
      role="alertdialog"
      accessibilityLabel={local.title}
      accessibilityDescription={local.description}
      closeOnBackdropPress={local.closeOnBackdropPress ?? true}
      closeOnEscape={local.closeOnEscape ?? true}
      testID={local.testID}
      class={local.class}
      onCancel={local.onCancel}
    >
      <DialogHeader>
        <DialogTitle>{local.title}</DialogTitle>
        <If when={local.description !== undefined}>
          <DialogDescription>{local.description}</DialogDescription>
        </If>
      </DialogHeader>
      <DialogFooter>
        <Button
          ref={(node) => {
            cancelButton = node;
          }}
          variant="outline"
          disabled={local.busy}
          label={local.cancelLabel ?? "Cancel"}
          onPress={local.onCancel}
        />
        <Button
          variant={local.destructive ? "destructive" : "default"}
          busy={local.busy}
          disabled={local.busy}
          label={local.confirmLabel ?? "Confirm"}
          onPress={local.onConfirm}
        />
      </DialogFooter>
    </Dialog>
  );
}
