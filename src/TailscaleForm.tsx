import { cleanup, openUrl, signal, Text, View, type JSX } from "nsh";
import { Vpn } from "vanta-native";
import type { TailAccount, TailscaleProfile, TsStatus, VpnEvent } from "./types";
import { Advanced, ErrorText, Field, ProfileForm, SecretField, TextField, errorMessage, t, type ProfileFormProps } from "./Advanced";
import { Button, Select, Switch } from "./ui";

export type TailscaleFormProps = ProfileFormProps<TailscaleProfile>;

export function TailscaleForm(props: TailscaleFormProps): JSX.Element {
  const accounts = signal<TailAccount[]>([]);
  const status = signal<TsStatus | null>(null);
  const loading = signal(false);
  const adding = signal(false);
  const refreshError = signal("");
  const accountError = signal("");
  const authUrl = signal("");
  const opening = signal(false);
  let stop: (() => void) | undefined;
  let disposed = false;
  cleanup(() => {
    disposed = true;
    stop?.();
    stop = undefined;
  });

  const update = (patch: Partial<TailscaleProfile>, secret = props.secret ?? "") =>
    props.onChange({ ...props.profile, ...patch }, secret);

  async function refresh() {
    if (loading()) return;
    loading.set(true);
    refreshError.set("");
    try {
      const nextStatus = await Vpn.tsStatus() as TsStatus;
      if (disposed) return;
      status.set(nextStatus);
      const nextAccounts = nextStatus.installed ? await Vpn.tsAccounts() as TailAccount[] : [];
      if (disposed) return;
      accounts.set(nextAccounts);
      if (nextStatus.error) refreshError.set(nextStatus.error);
    } catch (error) {
      if (!disposed) refreshError.set(errorMessage(error));
    } finally {
      if (!disposed) loading.set(false);
    }
  }
  void refresh();

  async function addAccount() {
    if (loading() || adding()) return;
    adding.set(true);
    accountError.set("");
    authUrl.set("");
    try {
      const unsubscribe = await Vpn.onEvent((message) => {
        const event = message as VpnEvent;
        if (!disposed && event.event === "auth-url" && /^https:\/\//i.test(event.payload)) {
          authUrl.set(event.payload);
        }
      });
      if (disposed) {
        unsubscribe();
        return;
      }
      stop = unsubscribe;
      await Vpn.tsAddAccount(props.profile.login_server);
    } catch (error) {
      if (!disposed) accountError.set(errorMessage(error));
    } finally {
      stop?.();
      stop = undefined;
      if (!disposed) {
        authUrl.set("");
        await refresh();
        if (!disposed) adding.set(false);
      }
    }
  }

  // The native core opens the browser on auth-url. This button lets the user open it again.
  async function openLogin() {
    if (opening() || !authUrl()) return;
    opening.set(true);
    accountError.set("");
    try {
      const result = await openUrl(authUrl());
      if (!disposed && !result.opened) accountError.set(t("forms.openLoginFailed"));
    } catch (error) {
      if (!disposed) accountError.set(errorMessage(error));
    } finally {
      if (!disposed) opening.set(false);
    }
  }

  const accountItems = () => {
    const items = [{ value: "", title: t("forms.activeAccount") }];
    for (const account of accounts()) {
      const name = account.account || account.nickname || account.id;
      const title = account.tailnet && account.tailnet !== name ? `${name} (${account.tailnet})` : name;
      items.push({ value: account.id, title: account.selected ? t("forms.activeItem", { name: title }) : title });
    }
    const id = props.profile.account_id;
    if (id && !items.some((item) => item.value === id)) items.push({ value: id, title: id });
    return items;
  };

  const exitItems = () => {
    const items = [{ value: "", title: t("forms.noExitNode") }];
    for (const node of status()?.exit_nodes ?? []) {
      const title = `${node.name} (${node.ip})`;
      items.push({ value: node.ip, title: node.online ? title : t("forms.offlineItem", { name: title }) });
    }
    const ip = props.profile.exit_node;
    if (ip && !items.some((item) => item.value === ip)) items.push({ value: ip, title: ip });
    return items;
  };

  return (
    <ProfileForm {...props}>
      <Field label={t("forms.account")} hint={t("forms.accountHint")}>
        <Select accessibilityLabel={t("forms.account")} items={accountItems()} value={props.profile.account_id}
          onChange={({ value }) => update({ account_id: value ?? "" })} />
        <Button class="self-start" variant="outline" label={t("forms.addAccount")}
          disabled={loading() || adding()} onPress={addAccount} />
        {adding() && <Text class="text-xs text-muted-foreground" accessibilityLiveRegion="polite">{t("forms.addingAccount")}</Text>}
        {Boolean(authUrl()) && (
          <Button class="self-start" variant="outline" label={t("forms.openLogin")} disabled={opening()} onPress={openLogin} />
        )}
        {Boolean(accountError()) && <ErrorText message={accountError()} />}
        {Boolean(refreshError()) && (
          <View class="gap-2">
            <ErrorText message={refreshError()} />
            <Button class="self-start" variant="outline" label={t("forms.retry")} disabled={adding()} onPress={refresh} />
          </View>
        )}
      </Field>
      <Field label={t("forms.exitNode")}>
        <Select accessibilityLabel={t("forms.exitNode")} items={exitItems()} value={props.profile.exit_node}
          onChange={({ value }) => update({ exit_node: value ?? "" })} />
      </Field>
      <Switch label={t("forms.acceptRoutes")} checked={props.profile.accept_routes}
        onChange={({ checked }) => update({ accept_routes: checked })} />
      <Switch label={t("forms.acceptDns")} checked={props.profile.accept_dns}
        onChange={({ checked }) => update({ accept_dns: checked })} />
      {Boolean(props.profile.exit_node) && (
        <Switch label={t("forms.allowLan")} checked={props.profile.exit_node_allow_lan}
          onChange={({ checked }) => update({ exit_node_allow_lan: checked })} />
      )}
      <Advanced>
        <TextField label={t("forms.loginServer")} hint={t("forms.loginServerHint")}
          value={props.profile.login_server} placeholder="https://controlplane.tailscale.com"
          onChange={({ value }) => update({ login_server: value })} />
        <TextField label={t("forms.hostname")} value={props.profile.hostname}
          onChange={({ value }) => update({ hostname: value })} />
        <SecretField label={t("forms.authKey")} value={props.secret ?? ""}
          onChange={({ value }) => update({}, value)} />
      </Advanced>
    </ProfileForm>
  );
}
