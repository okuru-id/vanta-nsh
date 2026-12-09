import { cleanup, computed, Picker, signal, split, Text, View, type JSX, type PickFileFilter } from "nsh";
import { Vpn } from "vanta-native";
import { GroupPicker } from "./GroupPicker";
import { t } from "./i18n";
import { useVpnStore } from "./store";
import type { Imported, Profile } from "./types";
import { Button, Input, PasswordInput, Switch, type InputProps, type PasswordInputProps } from "./ui";

export { t };

export interface AdvancedProps {
  children: JSX.Element;
  defaultOpen?: boolean;
  label?: string;
}

export function Advanced(props: AdvancedProps): JSX.Element {
  const open = signal(props.defaultOpen ?? false);
  return (
    <View class="gap-2">
      <Button
        variant="ghost"
        class="self-start"
        label={props.label ?? t("forms.advanced")}
        accessibilityState={{ expanded: open() }}
        onPress={() => open.set(!open())}
      />
      {open() && <View class="gap-3 rounded-md border border-border p-3">{props.children}</View>}
    </View>
  );
}

export interface ProfileFormProps<P extends Profile> {
  profile: P;
  secret?: string;
  onChange: (profile: P, secret: string) => void;
  /** Save through the store or the detail screen. Throw a save error to display it here. */
  onSave?: (profile: P, secret: string | null) => Profile | void | Promise<Profile | void>;
}

export function ErrorText(props: { message: string }): JSX.Element {
  return <Text class="text-sm text-destructive" accessibilityLiveRegion="polite">{props.message}</Text>;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function Field(props: { label: string; hint?: string; children: JSX.Element }): JSX.Element {
  return (
    <View class="gap-1">
      <Text class="text-sm font-medium text-foreground">{props.label}</Text>
      {props.children}
      {Boolean(props.hint) && <Text class="text-xs text-muted-foreground">{props.hint}</Text>}
    </View>
  );
}

export function TextField(props: InputProps & { label: string; hint?: string }): JSX.Element {
  const [field, input] = split(props, ["label", "hint"]);
  return (
    <Field label={field.label} hint={field.hint}>
      <Input accessibilityLabel={field.label} autoCorrect={false} autoCapitalize="none" {...input} />
    </Field>
  );
}

export function SecretField(props: PasswordInputProps & { label: string; hint?: string }): JSX.Element {
  const [field, input] = split(props, ["label", "hint"]);
  return (
    <Field label={field.label} hint={field.hint}>
      <PasswordInput
        accessibilityLabel={field.label}
        autoCorrect={false}
        autoCapitalize="none"
        showLabel={t("forms.show")}
        hideLabel={t("forms.hide")}
        showAccessibilityLabel={t("forms.showSecret")}
        hideAccessibilityLabel={t("forms.hideSecret")}
        {...input}
      />
    </Field>
  );
}

export function Reconnect(props: { checked: boolean; onChange: (checked: boolean) => void }): JSX.Element {
  return (
    <Switch
      label={t("forms.reconnect")}
      checked={props.checked}
      onChange={({ checked }) => props.onChange(checked)}
    />
  );
}

export function ProfileForm<P extends Profile>(props: ProfileFormProps<P> & {
  children: JSX.Element;
  validationError?: string;
}): JSX.Element {
  const { profiles } = useVpnStore();
  const groups = computed(() => profiles().map(({ group }) => group));
  const saving = signal(false);
  const saveError = signal("");
  let disposed = false;
  cleanup(() => { disposed = true; });
  const save = async () => {
    if (saving() || props.validationError || !props.onSave) return;
    const draft = props.profile;
    const secret = props.secret ?? "";
    saving.set(true);
    saveError.set("");
    try {
      const saved = await props.onSave({ ...draft, group: draft.group.trim() }, secret || null);
      if (!disposed && saved && saved.kind === draft.kind && props.profile === draft && (props.secret ?? "") === secret) {
        props.onChange(saved as P, secret);
      }
    } catch (error) {
      if (!disposed && props.profile.id === draft.id) saveError.set(errorMessage(error));
    } finally {
      if (!disposed) saving.set(false);
    }
  };

  return (
    <View class="gap-3">
      <TextField
        label={t("forms.name")}
        value={props.profile.name}
        onChange={({ value }) => props.onChange({ ...props.profile, name: value }, props.secret ?? "")}
      />
      <Field label={t("forms.group")}>
        <GroupPicker
          accessibilityLabel={t("forms.group")}
          groups={groups()}
          value={props.profile.group}
          onChange={(group) => props.onChange({ ...props.profile, group }, props.secret ?? "")}
        />
      </Field>
      {props.children}
      {Boolean(props.validationError) && <ErrorText message={props.validationError ?? ""} />}
      {Boolean(saveError()) && <ErrorText message={saveError()} />}
      {props.onSave && (
        <Button
          class="self-start"
          label={t("forms.save")}
          disabled={saving() || Boolean(props.validationError)}
          onPress={save}
        />
      )}
    </View>
  );
}

type ImportProfile = Imported["profile"];

export async function pickLocalFile(filters?: PickFileFilter[]) {
  const [file] = await Picker.pickFiles({ multiple: false, filters, maxSize: 1 });
  if (!file) return null;
  // The installed Picker returns metadata. Accept a path when a runtime supplies one.
  return {
    name: file.name,
    path: "path" in file && typeof file.path === "string" && file.path.startsWith("/") ? file.path : "",
  };
}

export function ImportConfig<P extends ImportProfile>(props: {
  profile: P;
  filters?: PickFileFilter[];
  onChange: ProfileFormProps<P>["onChange"];
}): JSX.Element {
  const path = signal("");
  const busy = signal(false);
  const selectedName = signal("");
  const warnings = signal<string[] | null>(null);
  const failure = signal("");
  let disposed = false;
  cleanup(() => { disposed = true; });

  async function run(browse: boolean) {
    if (busy()) return;
    const id = props.profile.id;
    const kind = props.profile.kind;
    const isCurrent = () => !disposed && props.profile.id === id && props.profile.kind === kind;
    busy.set(true);
    try {
      const selected = browse ? await pickLocalFile(props.filters) : undefined;
      if (selected === null || !isCurrent()) return;
      failure.set("");
      if (selected && !selected.path) {
        path.set("");
        selectedName.set(selected.name);
        return;
      }
      const localPath = selected?.path ?? path().trim();
      if (!localPath.startsWith("/")) {
        failure.set(t("forms.absolutePath"));
        return;
      }
      const result = await Vpn.importConfig(localPath, kind) as Imported;
      if (!isCurrent()) return;
      if (result.profile.kind !== kind) throw new Error(t("forms.wrongConfigType"));
      props.onChange({ ...result.profile, id, group: props.profile.group } as P, result.password ?? "");
      path.set("");
      selectedName.set("");
      warnings.set(result.warnings);
    } catch (error) {
      if (isCurrent()) failure.set(errorMessage(error));
    } finally {
      if (!disposed) busy.set(false);
    }
  }

  return (
    <Advanced label={t("forms.importConfig")}>
      <TextField
        label={t("forms.configPath")}
        value={path()}
        disabled={busy()}
        onChange={({ value }) => path.set(value)}
        hint={selectedName() ? t("forms.pickerPathMissing", { name: selectedName() }) : undefined}
      />
      <View class="flex-row flex-wrap gap-2">
        <Button variant="outline" label={t("forms.browseConfig")} disabled={busy()} onPress={() => run(true)} />
        <Button variant="outline" label={t("forms.importFile")} disabled={busy() || !path().trim()} onPress={() => run(false)} />
      </View>
      {Boolean(failure()) && <ErrorText message={failure()} />}
      {warnings() && (
        <View class="gap-1" accessibilityLiveRegion="polite">
          <Text class="text-sm text-foreground">{t("forms.imported")}</Text>
          <Each of={warnings() ?? []}>{(warning) => <Text class="text-sm text-muted-foreground">{warning()}</Text>}</Each>
        </View>
      )}
    </Advanced>
  );
}
