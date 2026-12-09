import { expect, test } from "nsh/test";
import { createVpnStore } from "./store";
import type { Profile, Snapshot, VpnEvent, WgProfile } from "./types";

const profile: WgProfile = {
  id: "vpn1",
  name: "Office",
  auto_reconnect: true,
  group: "",
  kind: "wireguard",
  config: "",
};
const connected: Snapshot = { id: profile.id, phase: "connected", message: "" };
const disconnected: Snapshot = { ...connected, phase: "disconnected" };

type StoreVpn = NonNullable<Parameters<typeof createVpnStore>[0]>;

function makeVpn(overrides: Partial<StoreVpn> = {}): StoreVpn {
  return {
    onEvent: async () => () => {},
    masterStatus: () => ({ enabled: false, unlocked: true }),
    masterLock: () => {},
    masterUnlock: async () => {},
    listProfiles: () => [],
    saveProfile: (value) => value,
    deleteProfile: () => {},
    statuses: () => [],
    connect: async () => {},
    disconnect: () => {},
    disconnectAll: () => {},
    ...overrides,
  };
}

test("loads profiles and updates them after changes to storage or the master key", async () => {
  let unlocked = false;
  let listCalls = 0;
  let saved: Profile[] = [];
  const store = createVpnStore(makeVpn({
    masterStatus: () => ({ enabled: true, unlocked }),
    masterLock: () => { unlocked = false; },
    masterUnlock: async () => { unlocked = true; },
    listProfiles: () => {
      listCalls++;
      return saved;
    },
    saveProfile: (value, secret) => {
      saved = [{ ...(value as Profile), name: "Saved by Rust" }];
      if (secret) throw new Error("Cannot save the secret");
      return saved[0];
    },
    deleteProfile: (id) => { saved = saved.filter((item) => item.id !== id); },
  }));

  store.load();
  expect(store.locked()).toBe(true);
  expect(listCalls).toBe(0);

  await store.unlock("password");
  expect(store.locked()).toBe(false);
  const result = store.saveProfile(profile);
  expect(store.profiles()).toEqual([result]);
  store.deleteProfile(profile.id);
  expect(store.profiles()).toEqual([]);

  expect(() => store.saveProfile(profile, "secret")).toThrow("Cannot save the secret");
  expect(store.profiles()).toEqual([result]);
  store.lock();
  expect(store.profiles()).toEqual([]);
  expect(store.masterStatus()).toEqual({ enabled: true, unlocked: false });
});

test("refreshes session status after connection actions", async () => {
  let snapshots: Snapshot[] = [];
  const store = createVpnStore(makeVpn({
    statuses: () => snapshots,
    connect: async (id, secret, remember) => {
      expect([id, secret, remember]).toEqual([profile.id, "secret", true]);
      snapshots = [connected];
    },
    disconnect: (id) => {
      expect(id).toBe(profile.id);
      snapshots = [disconnected];
    },
    disconnectAll: () => { snapshots = []; },
  }));

  await store.connect(profile.id, "secret", true);
  expect(store.statuses().get(profile.id)).toEqual(connected);
  store.disconnect(profile.id);
  expect(store.statuses().get(profile.id)).toEqual(disconnected);
  store.disconnectAll();
  expect(store.statuses().size).toBe(0);
});

test("applies native events until the subscription ends", async () => {
  let emit: (event: VpnEvent) => void = () => {};
  let stopped = 0;
  let profiles: Profile[] = [];
  const store = createVpnStore(makeVpn({
    listProfiles: () => profiles,
    statuses: () => [disconnected],
    onEvent: async (listener) => {
      emit = listener;
      return () => { stopped++; };
    },
  }));
  const events: VpnEvent[] = [];
  const stop = store.subscribe((event) => events.push(event));
  await Promise.resolve();
  expect(store.statuses().get(profile.id)).toEqual(disconnected);

  emit({ event: "conn-status", payload: connected });
  expect(store.statuses().get(profile.id)).toEqual(connected);
  emit({ event: "sessions", payload: [] });
  expect(store.statuses().size).toBe(0);
  profiles = [profile];
  emit({ event: "profiles-changed", payload: null });
  expect(store.profiles()).toEqual([profile]);
  const auth: VpnEvent = { event: "auth-url", payload: "https://example.com" };
  emit(auth);
  expect(events[3]).toEqual(auth);

  stop();
  stop();
  emit({ event: "conn-status", payload: connected });
  expect(stopped).toBe(1);
  expect(store.statuses().size).toBe(0);
});

test("stops the native listener if cleanup starts before registration ends", async () => {
  let stopped = false;
  const store = createVpnStore(makeVpn({
    onEvent: async () => () => { stopped = true; },
  }));
  store.subscribe()();
  await Promise.resolve();
  expect(stopped).toBe(true);
  expect(store.masterStatus()).toBeNull();
});
