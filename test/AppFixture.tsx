import { cleanup, host, mount } from "nsh";
import { Application, currentWindow, Window } from "nsh/desktop";
import { Vpn, type PathFilter } from "vanta-native";
import { App } from "../src/App";
import { createVpnStore } from "../src/store";
import { setupTray } from "../src/tray";
import type { FortiProfile, Imported, KvEntries, Profile, Snapshot, VpnEvent } from "../src/types";

const office: FortiProfile = {
  id: "office", name: "Office Forti", kind: "fortigate", group: "Work", auto_reconnect: true,
  host: "office.example.test", port: 443, username: "alice", trusted_certs: [],
  set_routes: true, set_dns: true, pppd_use_peerdns: false, exit_node: true,
};
let profiles: Profile[] = [office, {
  id: "plain-ssh", name: "Legacy terminal", kind: "ssh", group: "Work", auto_reconnect: false,
  host: "terminal.example.test", port: 22, user: "alice", auth: "key", key_path: "",
}];
const kv = { ...host.params.entries as KvEntries };
const statuses = new Map<string, Snapshot>();
const secrets = new Map([["office", "test-secret"]]);
const listeners = new Set<(message: unknown) => void>();
let locked = host.params.locked === true;
const picker = host.params.picker as unknown as {
  title: string;
  filters: PathFilter[];
  results: (string | null | { error: string })[];
} | undefined;
const configImport = host.params.configImport as unknown as {
  path: string;
  kind: Profile["kind"];
  result: Imported;
} | undefined;
let pickAttempt = 0;

// Host params do not keep key order, so compare fields directly.
function sameFilters(a: PathFilter[], b: PathFilter[]): boolean {
  return a.length === b.length && a.every((f, i) =>
    f.name === b[i].name && f.extensions.join() === b[i].extensions.join());
}

function emit(event: VpnEvent): void {
  if (event.event === "conn-status") statuses.set(event.payload.id, event.payload);
  for (const listener of listeners) listener(event);
}

const fake: Partial<typeof Vpn> = {
  onEvent: async (listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  masterStatus: () => ({ enabled: host.params.locked === true, unlocked: !locked }),
  masterUnlock: async (password) => {
    if (password !== "test-password") throw new Error("Wrong master password");
    locked = false;
    emit({ event: "profiles-changed", payload: null });
  },
  listProfiles: () => profiles,
  statuses: () => [...statuses.values()],
  kvLoad: (prefix) => Object.fromEntries(Object.entries(kv).filter(([key]) => key.startsWith(prefix))),
  kvSet: (key, value) => {
    if (value == null) delete kv[key];
    else kv[key] = value;
  },
  setLocale: () => {},
  requiredApps: async () => [],
  savedSecret: (id) => secrets.get(id) ?? null,
  saveProfile: (input, secret) => {
    const profile = input as Profile;
    if (profile.kind === "fortigate" && !profile.host) throw new Error("Enter a VPN host.");
    const saved = { ...profile, id: profile.id || `vpn-${profiles.length}` };
    profiles = [...profiles.filter(({ id }) => id !== saved.id), saved];
    if (secret) secrets.set(saved.id, secret);
    emit({ event: "profiles-changed", payload: null });
    return saved;
  },
  deleteProfile: (id) => {
    profiles = profiles.filter((profile) => profile.id !== id);
    secrets.delete(id);
    emit({ event: "profiles-changed", payload: null });
  },
  connect: async (id, secret) => {
    if (!profiles.some((profile) => profile.id === id)) throw new Error("Profile ID was not saved.");
    const hasSecret = Boolean(secret ?? secrets.get(id));
    emit({ event: "conn-status", payload: { id, phase: "connected", message: "" } });
    emit({
      event: "conn-log",
      payload: { id, kind: "fortigate", line: `Connected ${id}${hasSecret ? " with saved secret" : ""}` },
    });
  },
  disconnect: (id) => emit({ event: "conn-status", payload: { id, phase: "disconnected", message: "" } }),
  tunnelStats: async () => ({ rx: 1024, tx: 2048, routes: [{ dst: "10.0.0.0/8", dev: "tun0" }] }),
  resolveHost: async () => "192.0.2.10",
  pickPath: async (title, filters, directory) => {
    if (!picker || title !== picker.title || !sameFilters(filters, picker.filters) || directory) {
      throw new Error("Unexpected picker parameters.");
    }
    const result = picker.results[pickAttempt++];
    if (result && typeof result === "object") throw new Error(result.error);
    return result ?? null;
  },
  importConfig: async (path, kind) => {
    if (!configImport || path !== configImport.path || kind !== configImport.kind) {
      throw new Error("Unexpected config import.");
    }
    return configImport.result;
  },
  nbStatus: async () => ({ installed: false, state: "" }),
  tsStatus: async () => ({ installed: false, state: "" }),
};
Object.assign(Vpn, fake);

function Fixture() {
  const store = createVpnStore();
  const win = currentWindow();
  const providers = setupTray(store, win);
  cleanup(host.on<VpnEvent[]>("events", (events) => events.forEach(emit)));
  cleanup(host.on("lock", () => {
    locked = true;
    emit({ event: "profiles-changed", payload: null });
  }));
  cleanup(Application.on("secondInstance", () => win.focus()));
  return <App store={store} win={win} providers={providers} />;
}

mount(() => <Window id="main" title="Vanta" closeOnPress={false}><Fixture /></Window>);
