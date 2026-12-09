import { signal, type JSX } from "nsh";
import type { FortiProfile } from "./types";
import { Advanced, ImportConfig, ProfileForm, Reconnect, SecretField, TextField, t, type ProfileFormProps } from "./Advanced";
import { PortField, validPort } from "./PortField";
import { Switch } from "./ui";

export type FortiFormProps = ProfileFormProps<FortiProfile>;

export function FortiForm(props: FortiFormProps): JSX.Element {
  const update = (patch: Partial<FortiProfile>, secret = props.secret ?? "") =>
    props.onChange({ ...props.profile, ...patch }, secret);
  const certificateEdit = signal<{ text: string; certs: string[] } | null>(null);
  const trustedText = () => {
    const certs = props.profile.trusted_certs;
    const edit = certificateEdit();
    return edit && edit.certs.join("\n") === certs.join("\n") ? edit.text : certs.join("\n");
  };

  return (
    <ProfileForm {...props} validationError={!validPort(props.profile.port) ? t("profile.port_invalid") : undefined}>
      <TextField label={t("forms.host")} value={props.profile.host} placeholder="vpn.example.com"
        onChange={({ value }) => update({ host: value })} />
      <PortField value={props.profile.port} onChange={(port) => update({ port })} />
      <TextField label={t("forms.username")} value={props.profile.username}
        onChange={({ value }) => update({ username: value })} />
      <SecretField label={t("forms.password")} value={props.secret ?? ""}
        onChange={({ value }) => update({}, value)} />
      <Reconnect checked={props.profile.auto_reconnect} onChange={(auto_reconnect) => update({ auto_reconnect })} />
      <Switch label={t("forms.allTraffic")} checked={props.profile.exit_node}
        onChange={({ checked }) => update({ exit_node: checked })} />
      <Advanced>
        <TextField
          label={t("forms.trustedCerts")}
          value={trustedText()}
          multiline
          class="h-20"
          onChange={({ value }) => {
            const certs = value.split("\n").map((line) => line.trim()).filter(Boolean);
            certificateEdit.set({ text: value, certs });
            update({ trusted_certs: certs });
          }}
        />
        <Switch label={t("forms.serverRoutes")} checked={props.profile.set_routes}
          onChange={({ checked }) => update({ set_routes: checked })} />
        <Switch label={t("forms.officeDns")} checked={props.profile.set_dns}
          onChange={({ checked }) => update({ set_dns: checked })} />
        <Switch label={t("forms.pppdDns")} checked={props.profile.pppd_use_peerdns}
          onChange={({ checked }) => update({ pppd_use_peerdns: checked })} />
      </Advanced>
      <ImportConfig profile={props.profile} onChange={props.onChange} />
    </ProfileForm>
  );
}
