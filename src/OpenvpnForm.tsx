import { computed, View, type JSX } from "nsh";
import type { OvpnProfile } from "./types";
import { ImportConfig, ProfileForm, Reconnect, SecretField, TextField, t, type ProfileFormProps } from "./Advanced";

export function openvpnOptions(config: string): { needsAuth: boolean; blocked?: string } {
  let block = "";
  let needsAuth = false;
  let blocked: string | undefined;
  for (const raw of config.split("\n")) {
    const line = raw.trim();
    const tag = line.match(/^<(\/?)([\w-]+)>$/);
    if (tag) {
      if (!tag[1] && !block) block = tag[2];
      else if (tag[1] && block === tag[2]) block = "";
      continue;
    }
    if (!line || line.startsWith("#") || line.startsWith(";") || (block && block !== "connection")) continue;
    const words = line.split(/\s+/);
    let index = 0;
    while (words[index] === "setenv" && words[index + 1] === "opt") index += 2;
    const directive = words[index]?.replace(/^--/, "");
    if (directive === "auth-user-pass") needsAuth = true;
    if (directive && /^(?:script-security|up|down|route-up|route-pre-down|ipchange|tls-verify|auth-user-pass-verify|client-connect|client-disconnect|learn-address|plugin)$/.test(directive)) {
      blocked ??= directive;
    }
  }
  return { needsAuth, blocked };
}

export type OpenvpnFormProps = ProfileFormProps<OvpnProfile>;

export function OpenvpnForm(props: OpenvpnFormProps): JSX.Element {
  const options = computed(() => openvpnOptions(props.profile.config));
  const update = (patch: Partial<OvpnProfile>, secret = props.secret ?? "") =>
    props.onChange({ ...props.profile, ...patch }, secret);
  const validationError = () => {
    const name = options().blocked;
    return name ? t("forms.unsupportedDirective", { name }) : undefined;
  };

  return (
    <ProfileForm {...props} validationError={validationError()}>
      <TextField
        label={t("forms.ovpnRaw")}
        hint={t("forms.ovpnRawHint")}
        value={props.profile.config}
        multiline
        class="h-48 font-mono"
        invalid={Boolean(validationError())}
        onChange={({ value }) => update({ config: value })}
      />
      {options().needsAuth && (
        <View class="gap-3">
          <TextField label={t("forms.username")} value={props.profile.username}
            onChange={({ value }) => update({ username: value })} />
          <SecretField label={t("forms.password")} value={props.secret ?? ""}
            onChange={({ value }) => update({}, value)} />
        </View>
      )}
      <Reconnect checked={props.profile.auto_reconnect} onChange={(auto_reconnect) => update({ auto_reconnect })} />
      <ImportConfig profile={props.profile} onChange={props.onChange}
        filters={[{ name: t("forms.ovpnRaw"), extensions: ["ovpn", "conf"] }]} />
    </ProfileForm>
  );
}
