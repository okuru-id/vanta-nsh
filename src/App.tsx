import {
  batch, cleanup, computed, effect, keymap, Notifications, openUrl, Scroll, signal, Text,
  untracked, View, type InputRef, type JSX,
} from "nsh";
import { Application, type WindowRef } from "nsh/desktop";
import { Vpn } from "vanta-native";
import { errorMessage, ErrorText } from "./Advanced";
import { AnimatedTabsList } from "./AnimatedTabsList";
import { ConnectionKindPicker } from "./ConnectionKindPicker";
import { ConnectionTable, isFullTunnel, kindLabel, phaseLabel, profileEndpoint } from "./ConnectionTable";
import { FortiForm } from "./FortiForm";
import { loadLocale, t } from "./i18n";
import { KindIcon } from "./KindIcon";
import { LockScreen } from "./LockScreen";
import { NetbirdForm } from "./NetbirdForm";
import { OpenvpnForm } from "./OpenvpnForm";
import { applyAppearance, Preferences, preferenceTextSize, readPreference } from "./Preferences";
import { SshForm } from "./SshForm";
import type { createVpnStore } from "./store";
import { TailscaleForm } from "./TailscaleForm";
import type { setupTray } from "./tray";
import type { Kind, KvEntries, Phase, Profile, VpnEvent } from "./types";
import { Badge, Button, ConfirmDialog, Input, Tabs, TabsContent, TabsTrigger } from "./ui";
import { startUpdateChecks, updateStatus } from "./updater";
import { ActiveVpn, LogPanel, type LogLine } from "./VpnActivity";
import { WindowControls } from "./WindowControls";
import { WireguardForm } from "./WireguardForm";

const pages = ["connections", "vpn", "logs", "preferences"] as const;
type MainPage = typeof pages[number];
type Page = MainPage | "add" | "detail";
const activePhases: readonly Phase[] = ["connecting", "connected", "reconnecting", "disconnecting"];
const maxLogLines = 500;

interface Draft {
  profile: Profile;
  secret: string;
}

interface Confirmation {
  title: string;
  description: string;
  label: string;
  destructive?: boolean;
  run: () => void;
}

function newProfile(kind: Exclude<Kind, "ssh">, autoReconnect: boolean): Profile {
  const base = { id: "", name: "", group: "", auto_reconnect: autoReconnect };
  switch (kind) {
    case "fortigate":
      return {
        ...base, kind, host: "", port: 443, username: "", trusted_certs: [], set_routes: true,
        set_dns: true, pppd_use_peerdns: false, exit_node: false,
      };
    case "ssh_exit":
      return { ...base, kind, host: "", port: 22, user: "", auth: "password", key_path: "" };
    case "wireguard":
      return { ...base, kind, config: "" };
    case "openvpn":
      return { ...base, kind, config: "", username: "" };
    case "netbird":
      return { ...base, kind, name: "NetBird", management_url: "https://api.netbird.io:443", nb_profile: "default", hostname: "" };
    case "tailscale":
      return {
        ...base, kind, name: "Tailscale", account_id: "", login_server: "https://controlplane.tailscale.com",
        hostname: "", exit_node: "", exit_node_allow_lan: false, accept_routes: true, accept_dns: true,
      };
  }
}

interface ProfileEditorProps {
  draft: Draft;
  onChange: (profile: Profile, secret: string) => void;
  onSave: (profile: Profile, secret: string | null) => Profile;
}

function ProfileEditor(props: ProfileEditorProps): JSX.Element {
  const formProps = {
    get secret() { return props.draft.secret; },
    onChange: props.onChange,
    onSave: props.onSave,
  };
  const profile = <K extends Kind,>() => props.draft.profile as Profile & { kind: K };
  switch (props.draft.profile.kind) {
    case "fortigate":
      return <FortiForm {...formProps} profile={profile<"fortigate">()} />;
    case "ssh_exit":
      return <SshForm {...formProps} profile={profile<"ssh_exit">()} />;
    case "wireguard":
      return <WireguardForm {...formProps} profile={profile<"wireguard">()} />;
    case "openvpn":
      return <OpenvpnForm {...formProps} profile={profile<"openvpn">()} />;
    case "netbird":
      return <NetbirdForm {...formProps} profile={profile<"netbird">()} />;
    case "tailscale":
      return <TailscaleForm {...formProps} profile={profile<"tailscale">()} />;
    case "ssh":
      return null;
  }
}

interface AppProps {
  store: ReturnType<typeof createVpnStore>;
  win: WindowRef;
  providers: ReturnType<typeof setupTray>;
}

export function App(props: AppProps): JSX.Element {
  const { store, win, providers } = props;
  const entries = signal<KvEntries>({});
  const page = signal<Page>("connections");
  const preferenceTab = signal("general");
  const query = signal("");
  const draft = signal<Draft | null>(null);
  const confirm = signal<Confirmation | null>(null);
  const lines = signal<readonly LogLine[]>([]);
  const error = signal("");
  const action = signal<{ id: string; phase: Phase } | null>(null);
  const authUrl = signal("");
  const subscription = signal(0);
  const now = signal(Date.now());
  const connectedAt = signal<ReadonlyMap<string, number>>(new Map());
  const launchAtLogin = signal<boolean | null>(null);
  const changingAutostart = signal(false);
  const read = (key: string) => readPreference(entries(), key);
  const textSize = () => preferenceTextSize(entries());
  const sectionTitleSize = () => textSize() + 4;
  const vpnProfiles = computed(() => store.profiles().filter((profile) => profile.kind !== "ssh"));
  const ready = () => store.masterStatus() !== null && !store.locked();
  const unlocked = computed(() => store.masterStatus()?.unlocked);
  const busy = () => action() !== null || confirm() !== null;
  let search: InputRef | undefined;
  let disposed = false;
  let restorePage = true;

  function report(error: unknown): void {
    if (!disposed) showError(errorMessage(error));
  }

  function showError(message: string): void {
    error.set(message);
  }

  function loadSettings(): void {
    try {
      loadLocale();
      const saved = Vpn.kvLoad("vanta-") as KvEntries;
      entries.set(saved);
      applyAppearance(saved);
      if (restorePage && ready()) {
        page.set(read("start-page") === "vpn" ? "vpn" : "connections");
        restorePage = false;
      }
    } catch (failure) {
      report(failure);
    }
  }

  function setPreference(key: string, value: string): void {
    try {
      const storageKey = `vanta-${key}`;
      Vpn.kvSet(storageKey, value);
      const next = { ...entries(), [storageKey]: value };
      entries.set(next);
      applyAppearance(next);
      showError("");
    } catch (failure) {
      report(failure);
    }
  }

  async function refreshAutostart(): Promise<void> {
    try {
      launchAtLogin.set(await Application.launchAtLogin());
    } catch (failure) {
      report(failure);
    }
  }

  async function setAutostart(enabled: boolean): Promise<void> {
    if (changingAutostart()) return;
    changingAutostart.set(true);
    showError("");
    try {
      await Application.setLaunchAtLogin(enabled);
      await refreshAutostart();
    } catch (failure) {
      report(failure);
    } finally {
      changingAutostart.set(false);
    }
  }

  async function notify(id: string, title: string, body: string, test = false): Promise<void> {
    const state = win.state();
    if (read("task-notifications") === "false" || (!test && (!state || (state.visible && state.focused)))) return;
    try {
      if (test) await Notifications.requestPermission();
      const shown = await Notifications.show({ id, title, body, silent: read("task-notification-sound") === "false" });
      if (test && !shown) showError(t("prefs.notification_failed"));
    } catch (failure) {
      if (test) report(failure);
    }
  }

  function phaseOf(profile: Profile): Phase {
    const pending = action();
    if (profile.kind === "netbird" || profile.kind === "tailscale") {
      if (pending?.id === profile.id) return pending.phase;
      return providers.isConnected(profile) ? "connected" : "disconnected";
    }
    return store.statuses().get(profile.id)?.phase ?? "disconnected";
  }

  const active = computed(() => vpnProfiles().filter((profile) => activePhases.includes(phaseOf(profile))));
  const snapshots = computed(() => vpnProfiles().map((profile) => ({ profile, phase: phaseOf(profile) })));
  let previousPhases = new Map<string, Phase>();

  effect(() => {
    if (!ready()) return;
    const next = new Map<string, Phase>();
    const times = new Map<string, number>();
    const before = untracked(connectedAt);
    for (const { profile, phase } of snapshots()) {
      next.set(profile.id, phase);
      if (phase === "connected") times.set(profile.id, before.get(profile.id) ?? Date.now());
      const previous = previousPhases.get(profile.id);
      if (previous === undefined || phase === previous) continue;
      if (phase === "connected" || phase === "disconnected" || phase === "error") {
        untracked(() => void notify(`vpn:${profile.id}`, profile.name, phaseLabel(phase)));
      }
    }
    previousPhases = next;
    connectedAt.set(times);
  });

  function durationFor(profile: Profile): string {
    const seconds = Math.max(0, Math.floor((now() - (connectedAt().get(profile.id) ?? now())) / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((part) => String(part).padStart(2, "0")).join(":");
  }

  function onEvent(event: VpnEvent): void {
    if (store.locked()) return;
    if (event.event === "conn-log" && ready()) {
      const line = { ...event.payload, time: Date.now() };
      lines.update((current) => [...current.slice(1 - maxLogLines), line]);
    }
    if (event.event === "auth-url" && action() && /^https:\/\//i.test(event.payload)) authUrl.set(event.payload);
    if (event.event === "ts-changed") void providers.refreshMesh(true);
  }

  loadSettings();
  cleanup(startUpdateChecks());
  cleanup(() => { disposed = true; });
  effect(() => {
    subscription();
    return store.subscribe(onEvent);
  });

  effect(() => {
    const status = unlocked();
    if (status === undefined) return;
    if (status) {
      untracked(loadSettings);
    } else {
      untracked(() => batch(() => {
        navigate("connections");
        lines.set([]);
        query.set("");
        confirm.set(null);
        connectedAt.set(new Map());
        previousPhases.clear();
        authUrl.set("");
        entries.set({});
        loadSettings();
      }));
    }
  });

  effect(() => {
    if (!ready() || page() !== "vpn") return;
    void providers.refreshMesh();
    now.set(Date.now());
    const timer = setInterval(() => now.set(Date.now()), 1000);
    return () => clearInterval(timer);
  });

  effect(() => {
    if (ready() && page() === "preferences") void refreshAutostart();
  });

  cleanup(keymap.bind("ctrl+k", () => {
    if (!ready() || confirm()) return;
    if (page() !== "connections") navigate("connections");
    queueMicrotask(() => search?.focus());
  }, { when: "always", overFocused: true }));

  function navigate(next: Page): void {
    batch(() => {
      page.set(next);
      if (next !== "detail") draft.set(null);
      showError("");
    });
  }

  function openProfile(profile: Profile): void {
    if (!ready()) return;
    try {
      edit(profile, Vpn.savedSecret(profile.id) ?? "");
    } catch (failure) {
      report(failure);
    }
  }

  function edit(profile: Profile, secret = ""): void {
    batch(() => {
      draft.set({ profile, secret });
      navigate("detail");
    });
  }

  function pickKind(kind: Kind): void {
    if (kind !== "ssh") edit(newProfile(kind, read("vpn-default-reconnect") !== "false"));
  }

  function saveProfile(profile: Profile, secret: string | null): Profile {
    if (store.locked()) throw new Error(t("shell.locked"));
    const saved = store.saveProfile({ ...profile, group: profile.group.trim() }, secret);
    showError("");
    return saved;
  }

  async function runAction(profile: Profile, phase: Phase, run: () => void | Promise<void>): Promise<void> {
    if (!ready() || busy()) return;
    action.set({ id: profile.id, phase });
    showError("");
    try {
      await run();
    } catch (failure) {
      if (!store.locked()) {
        report(failure);
        if (profile.kind === "netbird" || profile.kind === "tailscale" || phaseOf(profile) !== "error") {
          void notify(`vpn:${profile.id}`, profile.name, errorMessage(failure));
        }
      }
    } finally {
      if (profile.kind === "netbird" || profile.kind === "tailscale") await providers.refreshMesh(true);
      batch(() => {
        authUrl.set("");
        action.set(null);
      });
    }
  }

  function requestConnect(profile: Profile, fromForm?: Draft): void {
    if (!ready() || busy() || activePhases.includes(phaseOf(profile))) return;
    const run = () => void runAction(profile, "connecting", async () => {
      const saved = fromForm ? saveProfile(fromForm.profile, fromForm.secret || null) : profile;
      if (fromForm) {
        action.set({ id: saved.id, phase: "connecting" });
        if (draft() === fromForm) draft.set({ profile: saved, secret: fromForm.secret });
      }
      switch (saved.kind) {
        case "netbird":
          await Vpn.nbUp(saved.id);
          break;
        case "tailscale":
          await Vpn.tsUp(saved.id);
          break;
        default:
          await store.connect(saved.id);
      }
    });

    const conflicts = isFullTunnel(profile)
      ? active().filter((other) => other.id !== profile.id && isFullTunnel(other))
      : [];
    if (conflicts.length) {
      confirm.set({
        title: t("vpn.conflict_title"),
        description: t("vpn.conflict_description", { names: conflicts.map((other) => other.name).join(", ") }),
        label: t("vpn.conflict_connect"),
        run,
      });
    } else run();
  }

  function disconnect(profile: Profile): Promise<void> {
    return runAction(profile, "disconnecting", () => {
      if (profile.kind === "netbird") return Vpn.nbDown();
      if (profile.kind === "tailscale") return Vpn.tsDown();
      store.disconnect(profile.id);
    });
  }

  function deleteProfile(profile: Profile): void {
    if (!ready() || busy()) return;
    const active = activePhases.includes(phaseOf(profile));
    confirm.set({
      title: active ? t("connections.disconnect_before_delete_title") : t("connections.delete_confirm_title", { name: profile.name }),
      description: active ? t("shell.disconnect_before_delete") : t("shell.delete_description"),
      label: active ? t("connections.disconnect") : t("connections.delete"),
      destructive: !active,
      run: () => {
        if (activePhases.includes(phaseOf(profile))) {
          void disconnect(profile);
        } else if (!active && ready()) {
          try {
            store.deleteProfile(profile.id);
            if (draft()?.profile.id === profile.id) navigate("connections");
          } catch (failure) {
            report(failure);
          }
        }
      },
    });
  }

  function clearLog(id?: string): void {
    lines.set(id ? lines().filter((line) => line.id !== id) : []);
  }

  async function openLogin(): Promise<void> {
    try {
      if (!(await openUrl(authUrl())).opened) showError(t("vpn.login_failed"));
    } catch (failure) {
      report(failure);
    }
  }

  const navPage = () => page() === "detail" || page() === "add" ? "connections" : page();
  const detailPhase = () => draft()?.profile.id ? phaseOf(draft()!.profile) : "disconnected";
  const updateDraft = (profile: Profile, secret: string) => draft.set({ profile, secret });

  return (
    <View class="flex-1 overflow-hidden rounded-(--radius) border-border bg-background"
      style={{ borderWidth: read("window-border") === "false" ? 0 : 1 }}>
      <View class="shrink-0 flex-row items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
        <View class="flex-1" desktop={{ windowDrag: true }}>
          <Text class="font-semibold text-foreground" style={{ fontSize: textSize() }}>Vanta</Text>
        </View>
        <If when={ready() && updateStatus().update !== null}>
          <Button size="sm" variant="outline" label={t("update.available", { version: updateStatus().update?.version ?? "" })}
            onPress={() => {
              preferenceTab.set("about");
              navigate("preferences");
            }} />
        </If>
        <WindowControls win={win} />
      </View>

      <If when={store.locked()}>
        <LockScreen class="flex-1" onUnlocked={() => store.load()} onReset={() => store.load()} />
      </If>

      <If when={!ready() && !store.locked() && !store.syncError()}>
        <View class="flex-1 items-center justify-center"><Text class="text-muted-foreground">{t("shell.loading")}</Text></View>
      </If>

      <If when={!!store.syncError() || !!error()}>
        <View class="shrink-0 flex-row flex-wrap items-center gap-3 border-b border-border px-5 py-2">
          <ErrorText message={store.syncError() ? errorMessage(store.syncError()) : error()} />
          {store.syncError() ? (
            <Button size="sm" variant="outline" label={t("shell.retry")} onPress={() => subscription.update((n) => n + 1)} />
          ) : <Button size="sm" variant="ghost" label={t("shell.dismiss")} onPress={() => showError("")} />}
        </View>
      </If>

      <If when={ready()}>
        <View class="shrink-0 flex-row flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-2">
          <Each of={pages}>{(section) => (
            <Button size="sm" testID={`nav-${section()}`}
              variant={navPage() === section() ? "default" : "ghost"} selected={navPage() === section()}
              label={t(`shell.${section()}`)} onPress={() => navigate(section())} />
          )}</Each>
          <View class="ml-auto w-60 max-w-full">
            <Input ref={(ref) => { search = ref; }} size="sm" testID="connection-search"
              accessibilityLabel={t("shell.search")} placeholder={t("shell.search_hint")}
              value={query()} selectTextOnFocus
              onChange={({ value }) => {
                query.set(value);
                if (page() !== "connections") navigate("connections");
              }} />
          </View>
          {!!query() && (
            <Button size="sm" variant="ghost" label={t("shell.clear_search")} onPress={() => {
              query.set("");
              search?.focus();
            }} />
          )}
        </View>

        <If when={!!authUrl()}>
          <View class="shrink-0 flex-row items-center gap-3 border-b border-border px-5 py-2">
            <Text class="text-sm text-foreground">{t("vpn.login_required")}</Text>
            <Button variant="outline" size="sm" label={t("vpn.open_login")} onPress={openLogin} />
          </View>
        </If>

        <View class="flex-1 min-h-0 gap-3 p-4"
          style={{ display: page() === "connections" ? "flex" : "none" }}>
          <View class="flex-row items-center justify-between gap-3">
            <Text class="font-semibold text-foreground" style={{ fontSize: sectionTitleSize() }}>{t("shell.connections")}</Text>
            <Button testID="add-connection" label={t("connections.add_connection")} onPress={() => navigate("add")} />
          </View>
          <ConnectionTable class="flex-1 min-h-0" store={store} profiles={vpnProfiles()} query={query()}
            busy={busy()} phaseOf={phaseOf} onOpen={openProfile}
            onConnect={requestConnect} onDisconnect={disconnect} onDelete={deleteProfile} />
        </View>

        <If when={page() === "add"}>
          <Scroll class="flex-1" contentClass="gap-4 p-4">
            <Button class="self-start" variant="ghost" label={t("shell.back_to_connections")} onPress={() => navigate("connections")} />
            <ConnectionKindPicker onPick={pickKind} />
          </Scroll>
        </If>

        <If when={page() === "detail"}>
          <View class="flex-1 min-h-0 gap-3 p-4">
            <View class="flex-row flex-wrap items-center gap-3">
              <Button variant="ghost" label={t("shell.back_to_connections")} onPress={() => navigate("connections")} />
              <KindIcon kind={draft()!.profile.kind} />
              <Text class="text-lg font-semibold text-foreground">{draft()?.profile.name || kindLabel(draft()!.profile.kind)}</Text>
              <Badge variant={detailPhase() === "connected" ? "default" : "outline"} label={phaseLabel(detailPhase())} />
              <View class="ml-auto flex-row gap-2">
                {activePhases.includes(detailPhase()) ? (
                  <Button variant="outline" label={t("connections.disconnect")}
                    disabled={busy() || detailPhase() === "disconnecting"} onPress={() => void disconnect(draft()!.profile)} />
                ) : (
                  <Button variant="outline" testID="detail-connect" label={t("connections.connect")} disabled={busy()}
                    onPress={() => requestConnect(draft()!.profile, draft()!)} />
                )}
                {!!draft()?.profile.id && (
                  <Button variant="ghost" label={t("connections.delete")} disabled={busy()}
                    onPress={() => deleteProfile(draft()!.profile)} />
                )}
              </View>
            </View>
            <Tabs defaultValue="profile" class="flex-1 min-h-0 gap-3">
              <AnimatedTabsList>
                <TabsTrigger value="profile" label={t("shell.profile")} />
                <TabsTrigger value="logs" label={t("shell.logs")} disabled={!draft()?.profile.id} />
              </AnimatedTabsList>
              <TabsContent value="profile" class="flex-1 min-h-0">
                <Scroll class="flex-1" contentClass="gap-4 rounded-md border border-border bg-card p-4">
                  <ProfileEditor draft={draft()!} onChange={updateDraft} onSave={saveProfile} />
                </Scroll>
              </TabsContent>
              <TabsContent value="logs" class="flex-1 min-h-0">
                <LogPanel profiles={vpnProfiles()} profileId={draft()?.profile.id ?? ""} lines={lines()} onClear={clearLog} />
              </TabsContent>
            </Tabs>
          </View>
        </If>

        <If when={page() === "vpn"}>
          <Scroll class="flex-1" contentClass="gap-4 p-4">
            <Text class="font-semibold text-foreground" style={{ fontSize: sectionTitleSize() }}>{t("shell.vpn")}</Text>
            {providers.meshError() !== null && (
              <View class="flex-row items-center gap-3">
                <ErrorText message={errorMessage(providers.meshError())} />
                <Button size="sm" variant="outline" label={t("shell.retry")} onPress={() => void providers.refreshMesh()} />
              </View>
            )}
            <ActiveVpn active={active()} phaseOf={phaseOf} durationFor={durationFor} busy={busy()} onDisconnect={disconnect}
              messageFor={(profile) => store.statuses().get(profile.id)?.message ?? ""}
              addressFor={(profile) => {
                const mesh = providers.mesh();
                if (profile.kind === "netbird" && providers.isConnected(profile) && mesh.netbird?.ip) return mesh.netbird.ip;
                if (profile.kind === "tailscale" && providers.isConnected(profile) && mesh.tailscale?.ips.length) return mesh.tailscale.ips.join(", ");
                return profileEndpoint(profile);
              }} />
          </Scroll>
        </If>

        <If when={page() === "logs"}>
          <View class="flex-1 min-h-0 gap-4 p-4">
            <Text class="font-semibold text-foreground" style={{ fontSize: sectionTitleSize() }}>{t("shell.logs")}</Text>
            <LogPanel lines={lines()} profiles={vpnProfiles()} onClear={clearLog} />
          </View>
        </If>

        <If when={page() === "preferences"}>
          <Scroll class="flex-1" contentClass="gap-4 p-4">
            <Text class="font-semibold text-foreground" style={{ fontSize: sectionTitleSize() }}>{t("shell.preferences")}</Text>
            <Preferences entries={entries()} tab={preferenceTab()} onTabChange={preferenceTab.set}
              launchAtLogin={launchAtLogin()} changingAutostart={changingAutostart()}
              onAutostart={setAutostart} onPreference={setPreference} onError={report}
              onNotify={() => void notify("test", "Vanta", t("prefs.notification_test_body"), true)} />
          </Scroll>
        </If>

        <ConfirmDialog open={confirm() !== null} title={confirm()?.title ?? ""} description={confirm()?.description}
          confirmLabel={confirm()?.label} cancelLabel={t("common.cancel")} destructive={confirm()?.destructive}
          onCancel={() => confirm.set(null)}
          onConfirm={() => {
            const current = confirm();
            confirm.set(null);
            if (ready()) current?.run();
          }} />
      </If>
    </View>
  );
}
