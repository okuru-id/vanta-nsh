import { cleanup, effect, signal, View, type JSX } from "nsh";
import { Vpn } from "vanta-native";
import type { NbProfile } from "./types";
import { Advanced, ErrorText, ProfileForm, SecretField, TextField, errorMessage, t, type ProfileFormProps } from "./Advanced";
import { Button, Select } from "./ui";

export type NetbirdFormProps = ProfileFormProps<NbProfile>;

export function NetbirdForm(props: NetbirdFormProps): JSX.Element {
  const profiles = signal<string[]>([]);
  const failure = signal("");
  let disposed = false;
  cleanup(() => { disposed = true; });
  const update = (patch: Partial<NbProfile>, secret = props.secret ?? "") =>
    props.onChange({ ...props.profile, ...patch }, secret);

  async function refreshProfiles() {
    failure.set("");
    try {
      const names = await Vpn.nbProfiles();
      if (!disposed) profiles.set(names);
    } catch (error) {
      if (!disposed) failure.set(errorMessage(error));
    }
  }
  effect(() => { void refreshProfiles(); });

  return (
    <ProfileForm {...props}>
      <TextField label={t("forms.managementUrl")} placeholder="https://api.netbird.io:443"
        hint={t("forms.managementUrlHint")} value={props.profile.management_url}
        onChange={({ value }) => update({ management_url: value })} />
      <TextField label={t("forms.nbProfile")} hint={t("forms.nbProfileHint")} value={props.profile.nb_profile}
        onChange={({ value }) => update({ nb_profile: value })} />
      {profiles().length > 0 && (
        <Select
          accessibilityLabel={t("forms.chooseProfile")}
          placeholder={t("forms.chooseProfile")}
          items={profiles().map((name) => ({ value: name, title: name }))}
          value={profiles().includes(props.profile.nb_profile) ? props.profile.nb_profile : null}
          onChange={({ value }) => { if (value !== null) update({ nb_profile: value }); }}
        />
      )}
      {Boolean(failure()) && (
        <View class="gap-2">
          <ErrorText message={failure()} />
          <Button class="self-start" variant="outline" label={t("forms.retry")} onPress={refreshProfiles} />
        </View>
      )}
      <Advanced>
        <TextField label={t("forms.hostname")} value={props.profile.hostname}
          onChange={({ value }) => update({ hostname: value })} />
        <SecretField label={t("forms.setupKey")} hint={t("forms.setupKeyHint")} value={props.secret ?? ""}
          onChange={({ value }) => update({}, value)} />
      </Advanced>
    </ProfileForm>
  );
}
