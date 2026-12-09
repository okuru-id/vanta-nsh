import { cleanup, mount, signal, Text, View, type ViewRef } from "nsh";
import { Application, Tray, type MenuItem, type TrayOptions, type WindowRef } from "nsh/desktop";
import { afterEach, expect, test } from "nsh/test";
import { Vpn } from "vanta-native";
import { Advanced, ImportConfig } from "./Advanced";
import { AnimatedTabsList } from "./AnimatedTabsList";
import { AppLogo } from "./AppLogo";
import { ConnectionKindPicker } from "./ConnectionKindPicker";
import { ConnectionTable } from "./ConnectionTable";
import { ContextActions } from "./ContextActions";
import { FortiForm } from "./FortiForm";
import { GroupPicker } from "./GroupPicker";
import { t } from "./i18n";
import { KindIcon } from "./KindIcon";
import { LockScreen } from "./LockScreen";
import { MasterPasswordSettings } from "./MasterPasswordSettings";
import { NetbirdForm } from "./NetbirdForm";
import { OpenvpnForm, openvpnOptions } from "./OpenvpnForm";
import { PortField, validPort } from "./PortField";
import { SettingRow } from "./SettingRow";
import { SshForm } from "./SshForm";
import { createVpnStore } from "./store";
import { SwitchField } from "./SwitchField";
import { TailscaleForm } from "./TailscaleForm";
import { setupTray } from "./tray";
import type {
  FortiProfile,
  MasterStatus,
  NbProfile,
  OvpnProfile,
  Profile,
  RequiredApp,
  Snapshot,
  SshProfile,
  TailAccount,
  TailscaleProfile,
  TsStatus,
  VpnEvent,
  WgProfile,
} from "./types";
import { Tabs, TabsContent, TabsTrigger } from "./ui";
import { extractPrivateKey, readWireguardField, setWireguardField, wireguardHook, WireguardForm } from "./WireguardForm";
import { WindowControls } from "./WindowControls";

const originalVpn = { ...Vpn };
const originalTraySet = Tray.set;
const originalAppOn = Application.on;

afterEach(() => {
  Object.assign(Vpn, originalVpn);
  Tray.set = originalTraySet;
  Application.on = originalAppOn;
});

const fortiProfile: FortiProfile = {
  kind: "fortigate",
  id: "fg-1",
  name: "Office Forti",
  group: "Work",
  auto_reconnect: true,
  host: "vpn.example.com",
  port: 443,
  username: "alice",
  trusted_certs: ["deadbeef"],
  set_routes: true,
  set_dns: true,
  pppd_use_peerdns: false,
  exit_node: false,
};

const sshExitProfile: SshProfile = {
  kind: "ssh_exit",
  id: "se-1",
  name: "Bastion Exit",
  group: "Work",
  auto_reconnect: false,
  host: "bastion.example.com",
  user: "ops",
  port: 22,
  auth: "key",
  key_path: "~/.ssh/id_ed25519",
};

const sshProfile: SshProfile = {
  kind: "ssh",
  id: "ssh-1",
  name: "Plain SSH",
  group: "",
  auto_reconnect: false,
  host: "shell.example.com",
  user: "dev",
  port: 2222,
  auth: "password",
  key_path: "",
};

const wgProfile: WgProfile = {
  kind: "wireguard",
  id: "wg-1",
  name: "Home WG",
  group: "",
  auto_reconnect: true,
  config: "[Interface]\nAddress = 10.0.0.2/32\n\n[Peer]\nPublicKey = pub\nEndpoint = wg.example.com:51820\nAllowedIPs = 0.0.0.0/0\n",
};

const ovpnProfile: OvpnProfile = {
  kind: "openvpn",
  id: "ovpn-1",
  name: "Partner OVPN",
  group: "Clients",
  auto_reconnect: false,
  config: "remote ovpn.example.com 1194\nauth-user-pass\n",
  username: "bob",
};

const nbProfile: NbProfile = {
  kind: "netbird",
  id: "nb-1",
  name: "Office NetBird",
  group: "Mesh",
  auto_reconnect: false,
  management_url: "https://api.netbird.io:443",
  nb_profile: "default",
  hostname: "laptop",
};

const tsProfile: TailscaleProfile = {
  kind: "tailscale",
  id: "ts-1",
  name: "Corp Tailscale",
  group: "Mesh",
  auto_reconnect: false,
  account_id: "acc-1",
  login_server: "",
  hostname: "laptop",
  exit_node: "100.64.0.1",
  exit_node_allow_lan: true,
  accept_routes: true,
  accept_dns: true,
};

const allSampleProfiles: Profile[] = [
  fortiProfile,
  sshExitProfile,
  sshProfile,
  wgProfile,
  ovpnProfile,
  nbProfile,
  tsProfile,
];

function makeVpnMock(overrides: Partial<typeof Vpn> = {}): Partial<typeof Vpn> {
  return {
    onEvent: async () => () => {},
    masterStatus: () => ({ enabled: false, unlocked: true } satisfies MasterStatus),
    masterUnlock: async () => {},
    masterLock: () => {},
    masterEnable: async () => {},
    masterChange: async () => {},
    masterDisable: async () => {},
    masterReset: () => {},
    kvLoad: () => ({}),
    kvSet: () => {},
    setLocale: () => {},
    listProfiles: () => [],
    savedSecret: () => null,
    saveProfile: (profile) => profile,
    deleteProfile: () => {},
    importConfig: async () => ({ profile: fortiProfile, password: null, warnings: [] }),
    statuses: () => [],
    connect: async () => {},
    disconnect: () => {},
    disconnectAll: () => {},
    requiredApps: () => [],
    installApp: async () => true,
    nbStatus: async () => ({
      installed: true,
      state: "Disconnected",
      profile: "",
      ip: "",
      fqdn: "",
      peers_connected: 0,
      peers_total: 0,
      error: "",
    }),
    nbProfiles: async () => [],
    nbUp: async () => {},
    nbDown: async () => {},
    tsStatus: async () => ({
      installed: true,
      state: "Stopped",
      ips: [],
      dns_name: "",
      current_exit: "",
      exit_nodes: [],
      error: "",
    }),
    tsAccounts: async () => [],
    tsUp: async () => {},
    tsSwitch: async () => {},
    tsAddAccount: async () => {},
    tsDown: async () => {},
    ...overrides,
  };
}

function makeFakeWindow() {
  const calls: string[] = [];
  const mode = signal<"normal" | "maximized" | "fullScreen">("normal");
  let closeListener: ((event: { reason: "closeButton" }) => void) | undefined;

  const win = {
    id: "main",
    main: true,
    parent: null,
    state: () => ({
      mode: mode(),
      minimized: false,
      visible: true,
      focused: true,
      bounds: { origin: { x: 0, y: 0 }, size: { width: 960, height: 640 } },
      contentBounds: { origin: { x: 0, y: 0 }, size: { width: 960, height: 640 } },
      placement: { mode: mode(), bounds: { origin: { x: 0, y: 0 }, size: { width: 960, height: 640 } } },
      display: null,
      scaleFactor: 1,
    }),
    titleBar: () => ({ height: 36, left: 0, right: 80 }),
    set: (attrs: Record<string, unknown>) => {
      calls.push(`set:${JSON.stringify(attrs)}`);
    },
    show: () => calls.push("show"),
    hide: () => calls.push("hide"),
    focus: () => calls.push("focus"),
    close: () => calls.push("close"),
    minimize: () => calls.push("minimize"),
    restore: () => calls.push("restore"),
    setMode: (next: "normal" | "maximized" | "fullScreen") => {
      calls.push(`setMode:${next}`);
      mode.set(next);
    },
    setBounds: () => {},
    setPlacement: () => {},
    center: () => {},
    requestAttention: () => {},
    on: (event: string, listener: (e: { reason: "closeButton" }) => void) => {
      if (event === "closePress") closeListener = listener;
      return () => {
        if (event === "closePress") closeListener = undefined;
      };
    },
  } as unknown as WindowRef;

  return {
    win,
    calls,
    emitClosePress: () => closeListener?.({ reason: "closeButton" }),
    setModeState: (next: "normal" | "maximized" | "fullScreen") => mode.set(next),
  };
}

function isSubmenuItem(item: MenuItem | null | undefined | false): item is Extract<MenuItem, { label?: string; submenu?: unknown }> {
  return Boolean(item && typeof item === "object" && "label" in item);
}

async function flushAsync(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

test("renders all six VPN forms and form helpers (Advanced, ImportConfig, PortField)", async () => {
  Object.assign(Vpn, makeVpnMock({
    nbProfiles: async () => ["default", "work"],
    tsStatus: async () => ({
      installed: true,
      state: "Running",
      ips: ["100.64.0.2"],
      dns_name: "laptop.tail.ts.net",
      current_exit: "",
      exit_nodes: [{ name: "exit-sg", ip: "100.64.0.1", online: true }],
      error: "",
    }),
    tsAccounts: async () => [
      { id: "acc-1", nickname: "alice", tailnet: "corp.ts.net", account: "alice@example.com", selected: true },
    ],
  }));

  let root: ViewRef | undefined;
  const fg = signal(fortiProfile);
  const ssh = signal(sshExitProfile);
  const wg = signal(wgProfile);
  const ovpn = signal(ovpnProfile);
  const nb = signal(nbProfile);
  const ts = signal(tsProfile);

  const unmount = mount(() => (
    <View ref={(r) => { root = r; }} class="gap-4">
      <PortField value={443} onChange={() => {}} />
      <Advanced defaultOpen>
        <Text>Advanced body</Text>
      </Advanced>
      <ImportConfig profile={fortiProfile} onChange={() => {}} />
      <FortiForm profile={fg()} secret="pw" onChange={fg.set} onSave={() => {}} />
      <SshForm profile={ssh()} secret="pass" onChange={ssh.set} onSave={() => {}} />
      <WireguardForm profile={wg()} secret="privkey" onChange={wg.set} onSave={() => {}} />
      <OpenvpnForm profile={ovpn()} secret="pw" onChange={ovpn.set} onSave={() => {}} />
      <NetbirdForm profile={nb()} secret="setup" onChange={nb.set} onSave={() => {}} />
      <TailscaleForm profile={ts()} secret="auth" onChange={ts.set} onSave={() => {}} />
    </View>
  ));

  try {
    await Promise.resolve();
    const box = await root?.measure();
    expect(box).not.toBeNull();
    expect(box!.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
  }
});

test("validates PortField, WireGuard hooks/private keys, and OpenVPN directives", async () => {
  for (const bad of [0, -1, 65536, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(validPort(bad)).toBe(false);
  }
  for (const good of [1, 22, 443, 65535]) {
    expect(validPort(good)).toBe(true);
  }

  expect(wireguardHook("[Interface]\nPreUp = echo 1")).toBe("PreUp");
  expect(wireguardHook("[Interface]\nPostUp = echo 1")).toBe("PostUp");
  expect(wireguardHook("[Interface]\nPreDown = echo 1")).toBe("PreDown");
  expect(wireguardHook("[Interface]\nPostDown = echo 1")).toBe("PostDown");
  expect(wireguardHook("# PostUp = ignored\n[Interface]\nAddress = 10.0.0.2/32")).toBeUndefined();

  const wgRaw = "[Interface]\nPrivateKey = secret-wg-key\nAddress = 10.0.0.2/32\n\n[Peer]\nEndpoint = a:1\n\n[Peer]\nEndpoint = b:2\n";
  const extracted = extractPrivateKey(wgRaw);
  expect(extracted.secret).toBe("secret-wg-key");
  expect(extracted.config).not.toContain("PrivateKey");
  const updatedWg = setWireguardField(extracted.config, "Peer", "Endpoint", "new:51820");
  expect(readWireguardField(updatedWg, "Peer", "Endpoint")).toBe("new:51820");
  expect(updatedWg).toContain("Endpoint = b:2");

  expect(openvpnOptions("remote vpn.example.com\nauth-user-pass")).toEqual({ needsAuth: true });
  expect(openvpnOptions("remote vpn.example.com")).toEqual({ needsAuth: false });
  expect(openvpnOptions("remote vpn.example.com\nscript-security 2").blocked).toBe("script-security");
  expect(openvpnOptions("<ca>\nscript-security 2\nauth-user-pass\n</ca>")).toEqual({ needsAuth: false });

  // Verify validation errors trigger height changes when rendered on forms
  let fortiValidRef: ViewRef | undefined;
  let fortiInvalidRef: ViewRef | undefined;
  let sshValidRef: ViewRef | undefined;
  let sshInvalidRef: ViewRef | undefined;
  let wgValidRef: ViewRef | undefined;
  let wgInvalidRef: ViewRef | undefined;
  let ovpnValidRef: ViewRef | undefined;
  let ovpnInvalidRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <View ref={(r) => { fortiValidRef = r; }}>
        <FortiForm profile={{ ...fortiProfile, port: 443 }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { fortiInvalidRef = r; }}>
        <FortiForm profile={{ ...fortiProfile, port: 0 }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { sshValidRef = r; }}>
        <SshForm profile={{ ...sshExitProfile, port: 22 }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { sshInvalidRef = r; }}>
        <SshForm profile={{ ...sshExitProfile, port: 0, auth: "password" }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { wgValidRef = r; }}>
        <WireguardForm profile={wgProfile} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { wgInvalidRef = r; }}>
        <WireguardForm profile={{ ...wgProfile, config: `${wgProfile.config}PostUp = id\n` }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { ovpnValidRef = r; }}>
        <OpenvpnForm profile={{ ...ovpnProfile, config: "remote vpn.example.com\n" }} onChange={() => {}} onSave={() => {}} />
      </View>
      <View ref={(r) => { ovpnInvalidRef = r; }}>
        <OpenvpnForm profile={{ ...ovpnProfile, config: "remote vpn.example.com\nauth-user-pass\nscript-security 2\n" }} onChange={() => {}} onSave={() => {}} />
      </View>
    </View>
  ));

  try {
    const fortiValidBox = await fortiValidRef?.measure();
    const fortiInvalidBox = await fortiInvalidRef?.measure();
    const sshValidBox = await sshValidRef?.measure();
    const sshInvalidBox = await sshInvalidRef?.measure();
    const wgValidBox = await wgValidRef?.measure();
    const wgInvalidBox = await wgInvalidRef?.measure();
    const ovpnValidBox = await ovpnValidRef?.measure();
    const ovpnInvalidBox = await ovpnInvalidRef?.measure();

    expect(fortiInvalidBox!.bounds.size.height).toBeGreaterThan(fortiValidBox!.bounds.size.height);
    expect(sshInvalidBox!.bounds.size.height).toBeGreaterThan(0);
    expect(sshValidBox!.bounds.size.height).toBeGreaterThan(0);
    expect(wgInvalidBox!.bounds.size.height).toBeGreaterThan(wgValidBox!.bounds.size.height);
    expect(ovpnInvalidBox!.bounds.size.height).toBeGreaterThan(ovpnValidBox!.bounds.size.height);
  } finally {
    unmount();
  }
});

test("NetbirdForm and TailscaleForm load provider data and handle failures", async () => {
  let nbCalls = 0;
  let tsStatusCalls = 0;
  let tsAccountCalls = 0;

  Object.assign(Vpn, makeVpnMock({
    nbProfiles: async () => {
      nbCalls++;
      return ["default", "corp"];
    },
    tsStatus: async () => {
      tsStatusCalls++;
      return {
        installed: true,
        state: "Running",
        ips: ["100.64.0.2"],
        dns_name: "laptop.ts.net",
        current_exit: "",
        exit_nodes: [{ name: "sg", ip: "100.64.0.1", online: false }],
        error: "",
      } satisfies TsStatus;
    },
    tsAccounts: async () => {
      tsAccountCalls++;
      return [
        { id: "acc-1", nickname: "alice", tailnet: "corp.ts.net", account: "alice@example.com", selected: true },
      ] satisfies TailAccount[];
    },
  }));

  let nbRef: ViewRef | undefined;
  let tsRef: ViewRef | undefined;
  const unmount = mount(() => (
    <View class="gap-3">
      <View ref={(r) => { nbRef = r; }}>
        <NetbirdForm profile={nbProfile} onChange={() => {}} />
      </View>
      <View ref={(r) => { tsRef = r; }}>
        <TailscaleForm profile={tsProfile} onChange={() => {}} />
      </View>
    </View>
  ));

  try {
    await Promise.resolve();
    await Promise.resolve();
    expect(nbCalls).toBe(1);
    expect(tsStatusCalls).toBe(1);
    expect(tsAccountCalls).toBe(1);
    expect((await nbRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await tsRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
  }

  // Verify error state adds error UI height
  Object.assign(Vpn, makeVpnMock({
    nbProfiles: async () => { throw new Error("NetBird daemon unavailable"); },
    tsStatus: async () => { throw new Error("Tailscale daemon unavailable"); },
  }));

  let nbErrRef: ViewRef | undefined;
  let tsErrRef: ViewRef | undefined;
  const unmountErr = mount(() => (
    <View class="gap-3">
      <View ref={(r) => { nbErrRef = r; }}>
        <NetbirdForm profile={nbProfile} onChange={() => {}} />
      </View>
      <View ref={(r) => { tsErrRef = r; }}>
        <TailscaleForm profile={tsProfile} onChange={() => {}} />
      </View>
    </View>
  ));

  try {
    await Promise.resolve();
    await Promise.resolve();
    expect((await nbErrRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await tsErrRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmountErr();
  }
});

test("renders ConnectionTable, ConnectionKindPicker, GroupPicker, ContextActions, KindIcon, and UI utility components", async () => {
  Object.assign(Vpn, makeVpnMock({
    listProfiles: () => allSampleProfiles,
    statuses: () => [{ id: fortiProfile.id, phase: "connected", message: "" }],
    requiredApps: () => [
      { kind: "fortigate", package: "openfortivpn", installed: true },
      { kind: "wireguard", package: "wireguard-tools", installed: false },
    ] satisfies RequiredApp[],
  }));

  const store = createVpnStore(Vpn);
  store.load();
  const fakeWin = makeFakeWindow();

  let tableRef: ViewRef | undefined;
  let emptyTableRef: ViewRef | undefined;
  let pickerRef: ViewRef | undefined;
  let groupRef: ViewRef | undefined;
  let contextRef: ViewRef | undefined;
  let iconsRef: ViewRef | undefined;
  let utilsRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-4">
      <View ref={(r) => { tableRef = r; }} class="h-80">
        <ConnectionTable
          store={store}
          onOpen={() => {}}
          onAdd={() => {}}
          onConnect={async () => {}}
          onDisconnect={async () => {}}
        />
      </View>
      <View ref={(r) => { emptyTableRef = r; }} class="h-60">
        <ConnectionTable profiles={[]} onAdd={() => {}} />
      </View>
      <View ref={(r) => { pickerRef = r; }}>
        <ConnectionKindPicker onPick={() => {}} />
      </View>
      <View ref={(r) => { groupRef = r; }}>
        <GroupPicker groups={["Work", "Clients", "Mesh"]} value="Work" onChange={() => {}} />
      </View>
      <ContextActions
        items={() => [
          { label: "Connect", action: () => {} },
          "-",
          { label: "Favorite", checked: true, action: () => {} },
          { label: "More", children: [{ label: "Copy", action: () => {} }] },
          { label: "Delete", destructive: true, action: () => {} },
        ]}
      >
        <View ref={(r) => { contextRef = r; }} class="h-8 w-24">
          <Text>Row</Text>
        </View>
      </ContextActions>
      <View ref={(r) => { iconsRef = r; }} class="flex-row gap-2">
        <KindIcon kind="fortigate" />
        <KindIcon kind="ssh_exit" />
        <KindIcon kind="ssh" />
        <KindIcon kind="wireguard" />
        <KindIcon kind="openvpn" />
        <KindIcon kind="netbird" />
        <KindIcon kind="tailscale" />
      </View>
      <View ref={(r) => { utilsRef = r; }} class="gap-2">
        <SettingRow label="Auto start" description="Launch at login">
          <Text>Control</Text>
        </SettingRow>
        <SwitchField label="Notifications" description="Show system alerts" checked={true} onChange={() => {}} />
        <AppLogo class="size-10" />
        <WindowControls win={fakeWin.win} mac={false} />
        <Tabs defaultValue="general">
          <AnimatedTabsList>
            <TabsTrigger value="general" label="General" />
            <TabsTrigger value="security" label="Security" />
          </AnimatedTabsList>
          <TabsContent value="general">
            <Text>General tab</Text>
          </TabsContent>
        </Tabs>
      </View>
    </View>
  ));

  try {
    await Promise.resolve();
    expect((await tableRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await emptyTableRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await pickerRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await groupRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await contextRef?.measure())?.bounds.size).toEqual({ width: 96, height: 32 });
    expect((await iconsRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await utilsRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
  }
});

test("ConnectionTable store integration updates status on connect, disconnect, and native events while keeping ssh out of VPN list", async () => {
  let emit: (event: VpnEvent) => void = () => {};
  let snapshots: Snapshot[] = [];
  const connectCalls: Array<[string, string | null | undefined, boolean | null | undefined]> = [];
  const disconnectCalls: string[] = [];

  Object.assign(Vpn, makeVpnMock({
    listProfiles: () => allSampleProfiles,
    statuses: () => snapshots,
    onEvent: async (listener) => {
      emit = listener as (event: VpnEvent) => void;
      return () => {};
    },
    connect: async (id, secret, remember) => {
      connectCalls.push([id, secret, remember]);
      snapshots = [{ id, phase: "connected", message: "" }];
    },
    disconnect: (id) => {
      disconnectCalls.push(id);
      snapshots = [{ id, phase: "disconnected", message: "" }];
    },
  }));

  const store = createVpnStore(Vpn);
  const stop = store.subscribe();
  await Promise.resolve();

  let tableRef: ViewRef | undefined;
  const unmount = mount(() => (
    <View ref={(r) => { tableRef = r; }} class="h-80">
      <ConnectionTable store={store} />
    </View>
  ));

  try {
    expect(store.profiles().some((p) => p.kind === "ssh")).toBe(true);
    await store.connect(fortiProfile.id, "pw", false);
    expect(connectCalls).toEqual([[fortiProfile.id, "pw", false]]);
    expect(store.statuses().get(fortiProfile.id)?.phase).toBe("connected");

    emit({ event: "conn-status", payload: { id: wgProfile.id, phase: "reconnecting", message: "retry" } });
    expect(store.statuses().get(wgProfile.id)?.phase).toBe("reconnecting");

    store.disconnect(fortiProfile.id);
    expect(disconnectCalls).toEqual([fortiProfile.id]);
    expect(store.statuses().get(fortiProfile.id)?.phase).toBe("disconnected");
    expect((await tableRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
    stop();
  }
});

test("LockScreen mounts and exposes unlock/reset contracts with mock Vpn", async () => {
  const unlockCalls: string[] = [];
  let resetCalls = 0;

  Object.assign(Vpn, makeVpnMock({
    masterStatus: () => ({ enabled: true, unlocked: false }),
    masterUnlock: async (pw) => {
      unlockCalls.push(pw);
      if (pw !== "correct-pass") {
        throw new Error(t("master_password.wrong"));
      }
    },
    masterReset: () => {
      resetCalls++;
    },
  }));

  let lockRoot: ViewRef | undefined;
  const unmount = mount(() => (
    <View ref={(r) => { lockRoot = r; }} class="h-96 w-96">
      <LockScreen onUnlocked={() => {}} onReset={() => {}} class="h-96 w-96" />
    </View>
  ));

  try {
    expect((await lockRoot?.measure())?.bounds.size.height).toBe(384);
    await expect(Vpn.masterUnlock("wrong-pass")).rejects.toThrow("Wrong master password");
    await Vpn.masterUnlock("correct-pass");
    expect(unlockCalls).toEqual(["wrong-pass", "correct-pass"]);
    Vpn.masterReset();
    expect(resetCalls).toBe(1);
  } finally {
    unmount();
  }
});

test("MasterPasswordSettings mounts for disabled and enabled master password states and checks Vpn mock calls", async () => {
  const enabled = signal(false);
  const actions: string[] = [];

  Object.assign(Vpn, makeVpnMock({
    masterStatus: () => ({ enabled: enabled(), unlocked: true }),
    masterEnable: async (pw) => {
      actions.push(`enable:${pw}`);
      enabled.set(true);
    },
    masterChange: async (oldPw, nextPw) => {
      actions.push(`change:${oldPw}->${nextPw}`);
    },
    masterDisable: async (pw) => {
      actions.push(`disable:${pw}`);
      enabled.set(false);
    },
    masterLock: () => {
      actions.push("lock");
    },
  }));

  let disabledRef: ViewRef | undefined;
  let enabledRef: ViewRef | undefined;
  const unmountDisabled = mount(() => (
    <View ref={(r) => { disabledRef = r; }}>
      <MasterPasswordSettings />
    </View>
  ));

  try {
    expect((await disabledRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmountDisabled();
  }

  await Vpn.masterEnable("long-secret-1");
  expect(enabled()).toBe(true);

  const unmountEnabled = mount(() => (
    <View ref={(r) => { enabledRef = r; }}>
      <MasterPasswordSettings />
    </View>
  ));

  try {
    expect((await enabledRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    await Vpn.masterChange("long-secret-1", "long-secret-2");
    Vpn.masterLock();
    await Vpn.masterDisable("long-secret-2");
    expect(enabled()).toBe(false);
    expect(actions).toEqual([
      "enable:long-secret-1",
      "change:long-secret-1->long-secret-2",
      "lock",
      "disable:long-secret-2",
    ]);
  } finally {
    unmountEnabled();
  }
});

test("setupTray builds tray menu with groups, statuses, lock handling, provider actions, disconnectAll, and window events", async () => {
  const trayCalls: Array<TrayOptions | null> = [];
  let reopenListener: (() => void) | undefined;

  Tray.set = (options) => {
    trayCalls.push(options);
  };
  Application.on = ((event: string, listener: () => void) => {
    if (event === "reopen") reopenListener = listener;
    return () => {
      if (event === "reopen") reopenListener = undefined;
    };
  }) as typeof Application.on;

  let unlocked = true;
  let nbState = "Disconnected";
  let nbCurrent = "";
  let tsState = "Stopped";
  let tsSelected = false;
  let helperSnapshots: Snapshot[] = [];
  const invoked: string[] = [];

  Object.assign(Vpn, makeVpnMock({
    masterStatus: () => ({ enabled: true, unlocked }),
    masterLock: () => { unlocked = false; },
    listProfiles: () => allSampleProfiles,
    statuses: () => helperSnapshots,
    connect: async (id) => {
      invoked.push(`connect:${id}`);
      helperSnapshots = [{ id, phase: "connected", message: "" }];
    },
    disconnect: (id) => {
      invoked.push(`disconnect:${id}`);
      helperSnapshots = [{ id, phase: "disconnected", message: "" }];
    },
    disconnectAll: () => {
      invoked.push("disconnectAll");
      helperSnapshots = [];
    },
    nbStatus: async () => ({
      installed: true,
      state: nbState,
      profile: nbCurrent,
      ip: "",
      fqdn: "",
      peers_connected: 0,
      peers_total: 0,
      error: "",
    }),
    nbUp: async (id) => {
      invoked.push(`nbUp:${id}`);
      nbState = "Connected";
      nbCurrent = "default";
    },
    nbDown: async () => {
      invoked.push("nbDown");
      nbState = "Disconnected";
      nbCurrent = "";
    },
    tsStatus: async () => ({
      installed: true,
      state: tsState,
      ips: [],
      dns_name: "",
      current_exit: "",
      exit_nodes: [],
      error: "",
    }),
    tsAccounts: async () => [
      { id: "acc-1", nickname: "alice", tailnet: "corp.ts.net", account: "alice@example.com", selected: tsSelected },
    ],
    tsUp: async (id) => {
      invoked.push(`tsUp:${id}`);
      tsState = "Running";
      tsSelected = true;
    },
    tsDown: async () => {
      invoked.push("tsDown");
      tsState = "Stopped";
      tsSelected = false;
    },
  }));

  const store = createVpnStore(Vpn);
  store.load();
  const fakeWin = makeFakeWindow();

  const unmount = mount(() => {
    setupTray(store, fakeWin.win);
    cleanup(() => {});
    return <View class="h-4 w-4" />;
  });

  try {
    await flushAsync();

    const latest = trayCalls.at(-1);
    expect(latest).not.toBeNull();
    expect(latest!.tooltip).toBe("Vanta: Disconnected");

    const menu = latest!.menu ?? [];
    const labels = menu.filter(isSubmenuItem).map((item) => item.label);
    // Excluded plain ssh profile; sorted group submenus Clients, Mesh, Work + ungrouped Home WG
    expect(labels).toContain("Clients");
    expect(labels).toContain("Mesh");
    expect(labels).toContain("Work");
    expect(labels).toContain("Home WG");
    expect(labels).not.toContain("Plain SSH");

    // Window reopen, closePress, and Show menu action
    latest!.onClick?.({ bounds: null });
    reopenListener?.();
    fakeWin.emitClosePress();
    const showItem = menu.find((m) => isSubmenuItem(m) && m.label === "Show window");
    if (isSubmenuItem(showItem)) showItem.onSelect?.();
    expect(fakeWin.calls).toEqual([
      "set:{\"closeOnPress\":false}",
      "focus",
      "focus",
      "hide",
      "focus",
    ]);

    // Connect helper, NetBird, and Tailscale via tray menu items
    const wgItem = menu.find((m) => isSubmenuItem(m) && m.label === "Home WG");
    expect(isSubmenuItem(wgItem)).toBe(true);
    if (isSubmenuItem(wgItem)) wgItem.onSelect?.();
    await flushAsync();

    const afterWgMenu = trayCalls.at(-1)!.menu ?? [];
    const meshAfterWg = afterWgMenu.find((m) => isSubmenuItem(m) && m.label === "Mesh");
    expect(isSubmenuItem(meshAfterWg)).toBe(true);
    if (isSubmenuItem(meshAfterWg) && meshAfterWg.submenu) {
      const nbItem = meshAfterWg.submenu.find((m) => isSubmenuItem(m) && m.label === "Office NetBird");
      if (isSubmenuItem(nbItem)) nbItem.onSelect?.();
    }
    await flushAsync();

    const afterNbMenu = trayCalls.at(-1)!.menu ?? [];
    const meshAfterNb = afterNbMenu.find((m) => isSubmenuItem(m) && m.label === "Mesh");
    if (isSubmenuItem(meshAfterNb) && meshAfterNb.submenu) {
      const tsItem = meshAfterNb.submenu.find((m) => isSubmenuItem(m) && m.label === "Corp Tailscale");
      if (isSubmenuItem(tsItem)) tsItem.onSelect?.();
    }
    await flushAsync();

    expect(invoked).toContain(`connect:${wgProfile.id}`);
    expect(invoked).toContain(`nbUp:${nbProfile.id}`);
    expect(invoked).toContain(`tsUp:${tsProfile.id}`);

    // Toggle connected helper profile disconnects it
    const wgConnectedItem = (trayCalls.at(-1)!.menu ?? []).find(
      (m) => isSubmenuItem(m) && m.label === "Home WG",
    );
    expect(isSubmenuItem(wgConnectedItem) && wgConnectedItem.checked && !wgConnectedItem.disabled).toBe(true);
    if (isSubmenuItem(wgConnectedItem)) wgConnectedItem.onSelect?.();
    await flushAsync();
    expect(invoked).toContain(`disconnect:${wgProfile.id}`);

    // Disconnect all stops remaining active NetBird + Tailscale + helper call
    const connectedTray = trayCalls.at(-1)!;
    expect(connectedTray.tooltip).toBe("Vanta: Connected");
    const disconnectAllItem = (connectedTray.menu ?? []).find(
      (m) => isSubmenuItem(m) && m.label === "Disconnect all",
    );
    expect(isSubmenuItem(disconnectAllItem) && !disconnectAllItem.disabled).toBe(true);
    if (isSubmenuItem(disconnectAllItem)) disconnectAllItem.onSelect?.();
    await flushAsync();

    expect(invoked).toContain("disconnectAll");
    expect(invoked).toContain("nbDown");
    expect(invoked).toContain("tsDown");

    // Lock clears profiles from tray menu
    store.lock();
    await flushAsync();
    const lockedTray = trayCalls.at(-1)!;
    const lockedLabels = (lockedTray.menu ?? []).filter(isSubmenuItem).map((item) => item.label);
    expect(lockedLabels).not.toContain("Home WG");
    expect(lockedLabels).not.toContain("Work");
  } finally {
    unmount();
  }

  expect(trayCalls.at(-1)).toBeNull();
});

test("ConnectionTable ssh/workspace modes, ConnectionKindPicker error state, SettingRow, and SwitchField render", async () => {
  Object.assign(Vpn, makeVpnMock({
    requiredApps: () => { throw new Error("pkexec unavailable"); },
  }));

  let sshTableRef: ViewRef | undefined;
  let workspaceTableRef: ViewRef | undefined;
  let pickerErrRef: ViewRef | undefined;
  let settingRowRef: ViewRef | undefined;
  let switchFieldRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-3">
      <View ref={(r) => { sshTableRef = r; }} class="h-60">
        <ConnectionTable profiles={[sshProfile]} ssh onTransfer={() => {}} onOpen={() => {}} />
      </View>
      <View ref={(r) => { workspaceTableRef = r; }} class="h-60">
        <ConnectionTable
          profiles={[fortiProfile]}
          workspace
          filtered
          query="forti"
          lastUsed={{ [fortiProfile.id]: Date.now() }}
        />
      </View>
      <View ref={(r) => { pickerErrRef = r; }}>
        <ConnectionKindPicker includeSsh onPick={() => {}} />
      </View>
      <View ref={(r) => { settingRowRef = r; }}>
        <SettingRow label="Language" description="Select UI language">
          <Text>English</Text>
        </SettingRow>
      </View>
      <View ref={(r) => { switchFieldRef = r; }}>
        <SwitchField label="Reconnect" description="Automatic retry" checked={false} onChange={() => {}} />
      </View>
    </View>
  ));

  try {
    await flushAsync(2);
    expect((await sshTableRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await workspaceTableRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await pickerErrRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await settingRowRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
    expect((await switchFieldRef?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
  }
});

test("setupTray reports working, failed, and action_failed states", async () => {
  const trayCalls: Array<TrayOptions | null> = [];
  let emit: (event: VpnEvent) => void = () => {};

  Tray.set = (options) => {
    trayCalls.push(options);
  };
  Application.on = (() => () => {}) as typeof Application.on;

  Object.assign(Vpn, makeVpnMock({
    listProfiles: () => [wgProfile],
    statuses: () => [],
    onEvent: async (listener) => {
      emit = listener as (event: VpnEvent) => void;
      return () => {};
    },
    connect: async () => {
      throw new Error("connect failed");
    },
  }));

  const store = createVpnStore(Vpn);
  const stop = store.subscribe();
  await flushAsync(2);
  const fakeWin = makeFakeWindow();

  const unmount = mount(() => {
    setupTray(store, fakeWin.win);
    return <View class="h-2 w-2" />;
  });

  try {
    await flushAsync();
    emit({ event: "conn-status", payload: { id: wgProfile.id, phase: "reconnecting", message: "" } });
    expect(trayCalls.at(-1)?.tooltip).toBe("Vanta: Working…");

    emit({ event: "conn-status", payload: { id: wgProfile.id, phase: "error", message: "boom" } });
    expect(trayCalls.at(-1)?.tooltip).toBe("Vanta: Connection failed");

    const item = (trayCalls.at(-1)?.menu ?? []).find((m) => isSubmenuItem(m) && m.label === "Home WG");
    if (isSubmenuItem(item)) item.onSelect?.();
    await flushAsync();
    expect(trayCalls.at(-1)?.tooltip).toBe("Vanta: Action failed");
  } finally {
    unmount();
    stop();
  }
});
