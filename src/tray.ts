import { cleanup, effect, signal } from "nsh";
import { Application, Tray, type MenuItem, type WindowRef } from "nsh/desktop";
import { Vpn } from "vanta-native";
import trayOff from "../assets/tray-off.png";
import trayOn from "../assets/tray-on.png";
import { t } from "./i18n";
import type { createVpnStore } from "./store";
import type { NbStatus, Phase, Profile, TailAccount, TsStatus } from "./types";

interface MeshState {
  netbird: NbStatus | null;
  tailscale: TsStatus | null;
  netbirdProfile: string | null;
  tailscaleAccount: string | null;
}

function isWorking(phase?: Phase): boolean {
  return phase === "connecting" || phase === "reconnecting" || phase === "disconnecting";
}

async function readTailscale(): Promise<{ status: TsStatus; account: string | null }> {
  const status = (await Vpn.tsStatus()) as TsStatus;
  if (status.state !== "Running") return { status, account: null };

  const accounts = (await Vpn.tsAccounts().catch(() => [])) as TailAccount[];
  return { status, account: accounts.find((account) => account.selected)?.id ?? "" };
}

/** Call once from the shell component with its subscribed store and window. */
export function setupTray(store: ReturnType<typeof createVpnStore>, win: WindowRef) {
  const mesh = signal<MeshState>({
    netbird: null, tailscale: null, netbirdProfile: null, tailscaleAccount: null,
  });
  const meshError = signal<unknown>(null);
  const busy = signal(false);
  const actionFailed = signal(false);
  let polling: Promise<void> | undefined;
  let disposed = false;

  async function readMesh(): Promise<void> {
    const [netbird, tailscale] = await Promise.allSettled([
      Promise.resolve().then(() => Vpn.nbStatus() as Promise<NbStatus>),
      readTailscale(),
    ]);
    if (disposed) return;

    const previous = mesh();
    const nb = netbird.status === "fulfilled" ? netbird.value : previous.netbird;
    mesh.set({
      netbird: nb,
      tailscale: tailscale.status === "fulfilled" ? tailscale.value.status : previous.tailscale,
      netbirdProfile: nb?.state === "Connected" ? nb.profile : null,
      tailscaleAccount: tailscale.status === "fulfilled" ? tailscale.value.account : previous.tailscaleAccount,
    });
    meshError.set(netbird.status === "rejected" ? netbird.reason
      : tailscale.status === "rejected" ? tailscale.reason : null);
  }

  async function refreshMesh(afterCurrent = false): Promise<void> {
    if (afterCurrent) await polling;
    if (disposed) return;
    return polling ??= readMesh().finally(() => { polling = undefined; });
  }

  function isConnected(profile: Profile): boolean {
    switch (profile.kind) {
      case "netbird":
        return mesh().netbirdProfile === profile.nb_profile;
      case "tailscale": {
        const account = mesh().tailscaleAccount;
        return account !== null && (!profile.account_id || account === profile.account_id);
      }
      default:
        return store.statuses().get(profile.id)?.phase === "connected";
    }
  }

  async function runAction(action: () => void | Promise<void>, refreshProviders: boolean): Promise<void> {
    if (disposed || busy()) return;
    busy.set(true);
    actionFailed.set(false);
    try {
      await action();
    } catch (error) {
      console.error(error);
      actionFailed.set(true);
    } finally {
      if (refreshProviders) await refreshMesh(true);
      busy.set(false);
    }
  }

  function toggleProfile(id: string): void {
    if (store.locked()) return;
    const profile = store.profiles().find((entry) => entry.id === id);
    if (!profile || profile.kind === "ssh") return;

    const connected = isConnected(profile);
    switch (profile.kind) {
      case "netbird":
        void runAction(() => connected ? Vpn.nbDown() : Vpn.nbUp(id), true);
        break;
      case "tailscale":
        void runAction(() => connected ? Vpn.tsDown() : Vpn.tsUp(id), true);
        break;
      default: {
        const phase = store.statuses().get(id)?.phase;
        if (isWorking(phase)) return;
        void runAction(() => connected ? store.disconnect(id) : store.connect(id), false);
      }
    }
  }

  async function disconnectAll(): Promise<void> {
    await refreshMesh();
    const { netbirdProfile, tailscaleAccount } = mesh();
    const actions = [() => store.disconnectAll()];
    if (netbirdProfile !== null) actions.push(() => Vpn.nbDown());
    if (tailscaleAccount !== null) actions.push(() => Vpn.tsDown());

    const results = await Promise.allSettled(actions.map(async (action) => action()));
    const failures = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : []);
    if (failures.length) throw new AggregateError(failures);
  }

  const showWindow = () => win.focus();
  win.set({ closeOnPress: false });
  const stopClosePress = win.on("closePress", () => win.hide());
  const stopReopen = Application.on("reopen", showWindow);

  effect(() => {
    void refreshMesh();
    const timer = setInterval(() => void refreshMesh(), 5000);
    return () => clearInterval(timer);
  });

  effect(() => {
    const statuses = store.statuses();
    const sessions = [...statuses.values()];
    const { netbirdProfile, tailscaleAccount } = mesh();
    const connected = netbirdProfile !== null || tailscaleAccount !== null
      || sessions.some((session) => session.phase === "connected");
    const working = sessions.some(({ phase }) => isWorking(phase));
    const runningAction = busy();
    const status = runningAction || working ? t("tray.working")
      : actionFailed() ? t("tray.action_failed")
      : connected ? t("tray.connected")
      : sessions.some(({ phase }) => phase === "error") ? t("tray.failed")
      : t("tray.disconnected");

    const profiles: MenuItem[] = [];
    const groups = new Map<string, MenuItem[]>();
    for (const profile of store.locked() ? [] : store.profiles()) {
      if (profile.kind === "ssh") continue;
      const item: MenuItem = {
        label: profile.name,
        checked: isConnected(profile),
        disabled: runningAction || isWorking(statuses.get(profile.id)?.phase),
        onSelect: () => toggleProfile(profile.id),
      };
      const group = profile.group?.trim();
      if (group) {
        const items = groups.get(group) ?? [];
        items.push(item);
        groups.set(group, items);
      } else {
        profiles.push(item);
      }
    }

    const submenus = Array.from(groups, ([label, submenu]) => ({ label, submenu }));
    submenus.sort((a, b) => a.label.localeCompare(b.label));

    Tray.set({
      icon: connected ? trayOn : trayOff,
      tooltip: `Vanta: ${status}`,
      onClick: showWindow,
      menu: [
        { label: status, disabled: true },
        ...submenus,
        ...profiles,
        { type: "separator" },
        {
          label: t("tray.disconnect_all"),
          disabled: runningAction || !(connected || working),
          onSelect: () => void runAction(disconnectAll, true),
        },
        { type: "separator" },
        { label: t("tray.show"), onSelect: showWindow },
        { label: t("tray.quit"), role: "quit" },
      ],
    });
  });

  cleanup(() => {
    disposed = true;
    stopClosePress();
    stopReopen();
    Tray.set(null);
  });

  return { mesh, meshError, isConnected, refreshMesh };
}
