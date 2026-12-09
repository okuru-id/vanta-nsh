import { mount, signal, View, type ViewRef } from "nsh";
import { expect, open, test } from "nsh/test";
import { FortiForm } from "./FortiForm";
import { OpenvpnForm, openvpnOptions } from "./OpenvpnForm";
import en from "./locales/en.json";
import { validPort } from "./PortField";
import { extractPrivateKey, readWireguardField, setWireguardField, wireguardHook } from "./WireguardForm";
import type { FortiProfile, OvpnProfile } from "./types";

const forti: FortiProfile = {
  kind: "fortigate",
  id: "forti-1",
  name: "Office",
  group: "",
  host: "vpn.example.com",
  port: 0,
  username: "user",
  trusted_certs: [],
  set_routes: true,
  set_dns: true,
  pppd_use_peerdns: false,
  exit_node: false,
  auto_reconnect: true,
};

const openvpn: OvpnProfile = {
  kind: "openvpn",
  id: "openvpn-1",
  name: "Office",
  group: "Work",
  config: "remote vpn.example.com",
  username: "",
  auto_reconnect: false,
};

test("accepts only whole ports from 1 to 65535", () => {
  for (const port of [0, -1, 65536, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(validPort(port)).toBe(false);
  }
  expect(validPort(1)).toBe(true);
  expect(validPort(65535)).toBe(true);
});

test("removes private keys and changes only the first WireGuard peer", () => {
  const raw = "[Interface]\r\n PrivateKey = test-key=\r\n# Note\r\n\r\n[Peer]\r\nEndpoint = old:1\r\n\r\n[Peer]\r\nEndpoint = other:2\r\n";
  const clean = extractPrivateKey(raw);
  expect(clean.secret).toBe("test-key=");
  expect(clean.config).not.toMatch(/PrivateKey/i);
  const edited = setWireguardField(clean.config, "Peer", "Endpoint", "new:3");
  expect(readWireguardField(edited, "Peer", "Endpoint")).toBe("new:3");
  expect(edited).toContain("# Note\r\n");
  expect(edited).toContain("[Peer]\r\nEndpoint = other:2\r\n");
  expect(wireguardHook("# PostUp = ignored\n")).toBeUndefined();
  expect(wireguardHook("[Interface]\r\n PostUp = blocked\r\n")).toBe("PostUp");
});

test("reads OpenVPN directives outside certificate blocks", () => {
  expect(openvpnOptions("remote vpn.example.com\nauth-user-pass")).toEqual({ needsAuth: true });
  expect(openvpnOptions("remote vpn.example.com\n; auth-user-pass\n<ca>\nauth-user-pass\nscript-security\n</ca>"))
    .toEqual({ needsAuth: false });
  expect(openvpnOptions("<connection>\nsetenv opt script-security 2\n</connection>").blocked).toBe("script-security");
});

test("mounts the FortiGate and OpenVPN forms in QuickJS", async () => {
  let root: ViewRef | undefined;
  const profile = signal(forti);
  const unmount = mount(() => (
    <View ref={(view) => { root = view; }} class="gap-3">
      <FortiForm profile={profile()} secret="test-password" onChange={profile.set} onSave={() => {}} />
      <OpenvpnForm profile={openvpn} onChange={() => {}} />
    </View>
  ));

  try {
    expect((await root?.measure())?.bounds.size.height).toBeGreaterThan(0);
    profile.set({ ...forti, port: 443 });
    expect((await root?.measure())?.bounds.size.height).toBeGreaterThan(0);
  } finally {
    unmount();
  }
});

test("fills the OpenVPN path and uses it when the user selects Import", async () => {
  const path = "/tmp/VPN profiles/office.ovpn";
  const app = await open("../test/AppFixture.tsx", {
    platform: "linux", width: 1100, height: 900,
    host: {
      params: {
        picker: {
          title: en["forms.browseConfig"],
          filters: [{ name: en["forms.ovpnRaw"], extensions: ["ovpn", "conf"] }],
          results: [path],
        },
        configImport: {
          path,
          kind: "openvpn",
          result: { profile: openvpn, password: null, warnings: [] },
        },
      },
    },
  });
  try {
    await app.press("id:add-connection");
    await app.press("OpenVPN");
    await app.press(en["forms.importConfig"]);
    await app.press(en["forms.browseConfig"]);
    expect(app.value(en["forms.configPath"])).toBe(path);
    expect(app.texts()).not.toContain(en["forms.imported"]);
    await app.press(en["forms.importFile"]);
    expect(app.texts()).toContain(en["forms.imported"]);
    expect(app.value(en["forms.ovpnRaw"])).toBe(openvpn.config);
  } finally {
    app.dispose();
  }
});

test("fills the SSH key path and keeps it after cancellation or a portal error", async () => {
  const path = "/tmp/SSH keys/id_ed25519";
  const app = await open("../test/AppFixture.tsx", {
    platform: "linux", width: 1100, height: 900,
    host: {
      params: {
        picker: {
          title: en["forms.browseKey"],
          filters: [],
          results: [path, null, { error: "XDG Desktop Portal file chooser is unavailable" }],
        },
      },
    },
  });
  try {
    await app.press("id:add-connection");
    await app.press("SSH exit");
    await app.press(`label:${en["forms.sshAuth"]}`);
    await app.press(en["forms.sshKey"]);
    await app.press(en["forms.browseKey"]);
    expect(app.value(en["forms.keyPath"])).toBe(path);
    await app.press(en["forms.browseKey"]);
    expect(app.value(en["forms.keyPath"])).toBe(path);
    expect(app.texts()).not.toContain(en["forms.pickerPortalUnavailable"]);
    await app.press(en["forms.browseKey"]);
    expect(app.texts()).toContain(en["forms.pickerPortalUnavailable"]);
    expect(app.value(en["forms.keyPath"])).toBe(path);
    await app.clear(en["forms.keyPath"]);
    await app.type(en["forms.keyPath"], "/tmp/manual-key");
    expect(app.value(en["forms.keyPath"])).toBe("/tmp/manual-key");
    expect(app.texts()).not.toContain(en["forms.pickerPortalUnavailable"]);
  } finally {
    app.dispose();
  }
});
