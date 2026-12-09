import { View, Text, type JSX } from "nsh";

/**
 * Layout baris pengaturan: label+deskripsi kiri, kontrol kanan.
 */
export function SettingRow(props: {
  label: string;
  description?: string;
  children?: JSX.Element | JSX.Element[];
  class?: string;
}): JSX.Element {
  return (
    <View
      class={`flex-row items-center gap-4 border-b border-border py-3 ${props.class || ""}`}
    >
      <View class="min-w-0 flex-1 gap-1">
        <Text class="font-medium text-foreground">{props.label}</Text>
        {!!props.description && (
          <Text class="text-sm text-muted-foreground">{props.description}</Text>
        )}
      </View>
      <View class="shrink-0">{props.children}</View>
    </View>
  );
}
