import { View, Text, type JSX } from "nsh";
import { Switch } from "./ui";

/**
 * Sakelar berlabel dengan deskripsi opsional.
 */
export function SwitchField(props: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  class?: string;
}): JSX.Element {
  return (
    <View class={`flex-row items-center justify-between gap-4 ${props.class || ""}`}>
      <View class="flex-1 gap-1">
        <Text class="font-medium text-foreground">{props.label}</Text>
        {!!props.description && (
          <Text class="text-xs text-muted-foreground">{props.description}</Text>
        )}
      </View>
      <Switch
        accessibilityLabel={props.label}
        checked={props.checked}
        onChange={({ checked }) => props.onChange(checked)}
        disabled={props.disabled}
      />
    </View>
  );
}
