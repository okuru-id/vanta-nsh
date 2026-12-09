import { signal, type JSX } from "nsh";
import { Field, t } from "./Advanced";
import { Input } from "./ui";

export interface PortFieldProps {
  value: number;
  onChange: (port: number) => void;
  label?: string;
  testID?: string;
}

export function validPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function PortField(props: PortFieldProps): JSX.Element {
  const edit = signal<{ text: string; port: number } | null>(null);
  const label = () => props.label ?? t("forms.port");
  const change = (text: string) => {
    const port = /^[0-9]+$/.test(text) && validPort(Number(text)) ? Number(text) : 0;
    edit.set({ text, port });
    props.onChange(port);
  };

  return (
    <Field label={label()}>
      <Input
        testID={props.testID}
        accessibilityLabel={label()}
        keyboardType="number-pad"
        value={edit()?.port === props.value ? edit()?.text : String(props.value)}
        invalid={!validPort(props.value)}
        accessibilityHint={!validPort(props.value) ? t("profile.port_invalid") : undefined}
        onChange={({ value }) => change(value)}
      />
    </Field>
  );
}
