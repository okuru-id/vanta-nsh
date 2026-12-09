import { expect, open, test, type App } from "nsh/test";
import en from "./src/locales/en.json";
import id from "./src/locales/id.json";
import type { VpnEvent } from "./src/types";

const desktop = { platform: "linux" as const, width: 1100, height: 760 };

async function fixture(params: Record<string, unknown> = {}): Promise<App> {
  const app = await open("./test/AppFixture.tsx", {
    ...desktop,
    host: { params },
  });
  return app;
}

test("opens the Vanta window and restores it from the tray", async () => {
  const app = await open("./App.tsx", desktop);
  try {
    expect(app.texts()).toContain("Vanta");
    await app.window("main").pressClose();
    expect(app.window("main").state()?.visible).toBe(false);
    expect(app.quit()).toBe(false);
    await app.reopen();
    expect(app.window("main").state()?.visible).toBe(true);
  } finally {
    app.dispose();
  }
});

test("falls back from the old SSH start page and searches from Preferences", async () => {
  const app = await fixture({ entries: { "vanta-start-page": '"ssh"' } });
  try {
    await app.waitUntil(() => app.texts().includes("Office Forti"));
    expect(app.texts()).not.toContain("Legacy terminal");
    await app.press("id:nav-preferences");
    await app.keyboard.press("Control+k");
    await app.keyboard.press("shift+o");
    expect(app.texts()).toContain(en["shell.clear_search"]);
    await app.type("id:connection-search", "FFICE.EXAMPLE");
    expect(app.texts()).toContain("Office Forti");
    await app.type("id:connection-search", "missing");
    expect(app.texts()).toContain(en["connections.empty_filtered"]);
    await app.press(en["shell.clear_search"]);
    expect(app.texts()).toContain("Office Forti");
  } finally {
    app.dispose();
  }
});

test("uses the saved secret and requests confirmation for a second full tunnel", async () => {
  const app = await fixture();
  try {
    await app.press(`${en["connections.connect"]} Office Forti`);
    await app.press("id:nav-logs");
    expect(app.texts().some((text) => text.endsWith("Connected office with saved secret"))).toBe(true);
    await app.press("id:nav-connections");
    await app.press("id:add-connection");
    await app.press("SSH exit");
    await app.press("id:detail-connect");
    expect(app.texts()).toContain(en["vpn.conflict_title"]);
    await app.press(en["common.cancel"]);
    expect(app.texts()).not.toContain(en["vpn.conflict_title"]);
  } finally {
    app.dispose();
  }
});

test("loads the saved VPN start page and switches the shell language", async () => {
  const app = await fixture({ entries: { "vanta-start-page": "vpn" } });
  try {
    expect(app.texts()).toContain(en["phase.disconnected"]);
    await app.press("id:nav-preferences");
    await app.press(`label:${en["prefs.language"]}`);
    await app.press("Bahasa Indonesia");
    expect(app.texts()).toContain(id["shell.preferences"]);
    await app.press("id:prefs-about");
    expect(app.texts()).toContain(id["update.title"]);
    expect(app.texts()).toContain(id["update.check"]);
  } finally {
    app.dispose();
  }
});

test("creates a profile, blocks a failed save, then connects with the saved ID", async () => {
  const app = await fixture();
  try {
    await app.press("id:add-connection");
    for (const kind of ["FortiGate", "SSH exit", "WireGuard", "OpenVPN", "NetBird", "Tailscale"]) {
      expect(app.texts()).toContain(kind);
    }
    await app.press("FortiGate");
    await app.type(en["forms.name"], "Test branch");
    await app.press("id:detail-connect");
    expect(app.texts()).toContain("Enter a VPN host.");
    await app.type(en["forms.host"], "branch.example.test");
    await app.type(en["forms.username"], "bob");
    await app.press("id:detail-connect");
    await app.press("id:nav-vpn");
    await app.waitUntil(() => app.texts().includes("Received 1.0 KiB"));
    expect(app.texts()).toContain("Test branch");
    expect(app.texts()).toContain("192.0.2.10");
    expect(app.texts()).toContain("10.0.0.0/8  tun0");
    await app.press("id:nav-logs");
    expect(app.texts().some((text) => text.endsWith("Connected vpn-2"))).toBe(true);
    await app.press("id:nav-vpn");
    await app.press(en["connections.disconnect"]);
    expect(app.texts()).toContain(en["phase.disconnected"]);
  } finally {
    app.dispose();
  }
});

test("keeps the latest 500 log lines across navigation and clears them", async () => {
  const app = await fixture();
  try {
    const events: VpnEvent[] = Array.from({ length: 501 }, (_, i) => ({
      event: "conn-log",
      payload: { id: "office", kind: "fortigate", line: `message-${String(i).padStart(3, "0")}` },
    }));
    await app.host.send("events", events);
    await app.press("id:nav-logs");
    expect(app.texts().filter((text) => text.includes("message-"))).toHaveLength(500);
    expect(app.texts().some((text) => text.endsWith("message-000"))).toBe(false);
    expect(app.texts().some((text) => text.includes("Office Forti") && text.endsWith("message-500"))).toBe(true);
    await app.press("id:nav-vpn");
    await app.press("id:nav-logs");
    expect(app.texts().filter((text) => text.includes("message-"))).toHaveLength(500);
    await app.press(en["log.clear"]);
    expect(app.texts()).toContain(en["log.empty"]);
  } finally {
    app.dispose();
  }
});

test("saves an edit and deletes the profile after confirmation", async () => {
  const app = await fixture();
  try {
    await app.rightClick("Office Forti");
    await app.chooseMenuItem(en["connections.edit"]);
    await app.type(en["forms.name"], " edited");
    await app.press(en["forms.save"]);
    await app.press("id:nav-connections");
    expect(app.texts()).toContain("Office Forti edited");
    expect(app.texts()).not.toContain("Office Forti");
    await app.rightClick("Office Forti edited");
    await app.chooseMenuItem(en["connections.edit"]);
    await app.press(en["connections.delete"]);
    await app.press(en["common.cancel"]);
    expect(app.texts()).toContain("Office Forti edited");
    await app.press(en["connections.delete"]);
    await app.press(en["connections.delete"]);
    expect(app.texts()).toContain(en["connections.empty_all"]);
  } finally {
    app.dispose();
  }
});

test("loads the saved locale on the lock screen and clears the log on lock", async () => {
  const app = await fixture({ locked: true, entries: { "vanta-lang": "id" } });
  try {
    await app.waitUntil(() => app.texts().includes(id["common.unlock"]));
    expect(app.texts()).not.toContain("Office Forti");
    for (const key of "test-password") await app.keyboard.press(key === "-" ? "minus" : key);
    await app.press(id["common.unlock"]);
    await app.waitUntil(() => app.texts().includes("Office Forti"));
    await app.host.send("events", [{ event: "conn-log", payload: { id: "office", kind: "fortigate", line: "test log entry" } }]);
    await app.press("id:nav-logs");
    expect(app.texts().some((text) => text.endsWith("test log entry"))).toBe(true);
    await app.host.send("lock");
    await app.waitUntil(() => app.texts().includes(id["common.unlock"]));
    for (const key of "test-password") await app.keyboard.press(key === "-" ? "minus" : key);
    await app.press(id["common.unlock"]);
    await app.press("id:nav-logs");
    expect(app.texts()).toContain(id["log.empty"]);
  } finally {
    app.dispose();
  }
});
