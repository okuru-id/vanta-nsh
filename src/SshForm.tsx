import { cleanup, computed, effect, signal, Text, View, type JSX } from "nsh";
import type { SshAuth, SshProfile } from "./types";
import {
  ErrorText, Field, ProfileForm, Reconnect, SecretField, TextField, errorMessage, pickLocalPath, t,
  type ProfileFormProps,
} from "./Advanced";
import { PortField, validPort } from "./PortField";
import { Button, Select } from "./ui";

export type SshFormProps = ProfileFormProps<SshProfile>;

export function SshForm(props: SshFormProps): JSX.Element {
  const secrets: Record<SshAuth, string> = { password: "", key: "" };
  const visible = signal(false);
  const picking = signal(false);
  const keyAuth = computed(() => props.profile.auth === "key");
  const pickerError = signal("");
  const update = (patch: Partial<SshProfile>, secret = props.secret ?? "") =>
    props.onChange({ ...props.profile, ...patch }, secret);
  let disposed = false;
  cleanup(() => { disposed = true; });
  let previousId = props.profile.id;
  let previousKind = props.profile.kind;
  effect(() => {
    const { id, kind } = props.profile;
    if (id === previousId && kind === previousKind) return;
    previousId = id;
    previousKind = kind;
    secrets.password = "";
    secrets.key = "";
    visible.set(false);
    pickerError.set("");
  });

  const changeAuth = (auth: SshAuth) => {
    if (auth === props.profile.auth) return;
    secrets[props.profile.auth] = props.secret ?? "";
    visible.set(false);
    pickerError.set("");
    update({ auth }, secrets[auth]);
  };

  const browse = async () => {
    if (picking()) return;
    const id = props.profile.id;
    const current = () => !disposed && props.profile.id === id && props.profile.auth === "key";
    picking.set(true);
    pickerError.set("");
    try {
      const path = await pickLocalPath(t("forms.browseKey"));
      if (path !== null && current()) update({ key_path: path });
    } catch (error) {
      if (current()) pickerError.set(errorMessage(error));
    } finally {
      if (!disposed) picking.set(false);
    }
  };

  return (
    <ProfileForm {...props} validationError={!validPort(props.profile.port) ? t("profile.port_ssh_invalid") : undefined}>
      <TextField label={t("forms.sshHost")} value={props.profile.host} placeholder="server.example.com"
        onChange={({ value }) => update({ host: value })} />
      <PortField label={t("forms.sshPort")} value={props.profile.port} onChange={(port) => update({ port })} />
      <TextField label={t("forms.sshUser")} value={props.profile.user}
        onChange={({ value }) => update({ user: value })} />
      <Field label={t("forms.sshAuth")}>
        <Select
          accessibilityLabel={t("forms.sshAuth")}
          value={props.profile.auth}
          items={[
            { value: "password", title: t("forms.password") },
            { value: "key", title: t("forms.sshKey") },
          ]}
          onChange={({ value }) => { if (value === "key" || value === "password") changeAuth(value); }}
        />
      </Field>
      {keyAuth() && (
        <View class="gap-2">
          <TextField label={t("forms.keyPath")} value={props.profile.key_path} placeholder="~/.ssh/id_ed25519" disabled={picking()}
            onChange={({ value }) => {
              pickerError.set("");
              update({ key_path: value });
            }} />
          <Button class="self-start" variant="outline" label={t("forms.browseKey")} disabled={picking()} onPress={browse} />
          {Boolean(pickerError()) && <ErrorText message={pickerError()} />}
        </View>
      )}
      <SecretField
        label={t(props.profile.auth === "key" ? "forms.keyPassphrase" : "forms.sshPassword")}
        value={props.secret ?? ""}
        visible={visible()}
        onVisibleChange={visible.set}
        onChange={({ value }) => update({}, value)}
      />
      {props.profile.kind === "ssh_exit" && (
        <View class="gap-1">
          <Reconnect checked={props.profile.auto_reconnect} onChange={(auto_reconnect) => update({ auto_reconnect })} />
          <Text class="text-xs text-muted-foreground">
            {t(props.profile.auth === "key" ? "forms.sshKeyHint" : "forms.sshPasswordHint")}
          </Text>
          <Text class="text-xs text-muted-foreground">{t("forms.sshExitHint")}</Text>
        </View>
      )}
    </ProfileForm>
  );
}
