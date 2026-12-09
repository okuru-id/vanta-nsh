import { batch, computed, effect, signal, type Accessor } from "nsh";
import { Vpn, type VpnModule } from "vanta-native";
import type { MasterStatus, Profile, Snapshot, VpnEvent } from "./types";

type StoreVpn = Pick<VpnModule,
  | "onEvent"
  | "masterStatus" | "masterLock" | "masterUnlock"
  | "listProfiles" | "saveProfile" | "deleteProfile"
  | "statuses" | "connect" | "disconnect" | "disconnectAll"
>;

export function createVpnStore(vpn: StoreVpn = Vpn) {
  const profiles = signal<readonly Profile[]>([]);
  const statuses = signal<ReadonlyMap<string, Snapshot>>(new Map());
  const masterStatus = signal<MasterStatus | null>(null);
  const syncError = signal<unknown>(null);
  const locked = computed(() => masterStatus()?.unlocked === false);

  function loadProfiles(): void {
    const status = vpn.masterStatus() as MasterStatus;
    batch(() => {
      masterStatus.set(status);
      profiles.set(status.unlocked ? (vpn.listProfiles() as Profile[]) : []);
    });
  }

  function setStatuses(snapshots: Snapshot[]): void {
    statuses.set(new Map(snapshots.map((snapshot) => [snapshot.id, snapshot])));
  }

  function loadStatuses(): void {
    setStatuses(vpn.statuses() as Snapshot[]);
  }

  function load(): void {
    loadProfiles();
    loadStatuses();
    syncError.set(null);
  }

  function saveProfile(profile: Profile, secret?: string | null): Profile {
    try {
      return vpn.saveProfile(profile, secret) as Profile;
    } finally {
      // Rust can save the profile before it fails to save the secret.
      loadProfiles();
    }
  }

  function deleteProfile(id: string): void {
    vpn.deleteProfile(id);
    loadProfiles();
  }

  async function connect(id: string, secret?: string | null, remember?: boolean | null): Promise<void> {
    try {
      await vpn.connect(id, secret, remember);
    } finally {
      loadStatuses();
    }
  }

  function disconnect(id: string): void {
    vpn.disconnect(id);
    loadStatuses();
  }

  function disconnectAll(): void {
    vpn.disconnectAll();
    loadStatuses();
  }

  function lock(): void {
    vpn.masterLock();
    loadProfiles();
  }

  async function unlock(password: string): Promise<void> {
    await vpn.masterUnlock(password);
    loadProfiles();
  }

  function subscribe(onEvent?: (event: VpnEvent) => void): () => void {
    let closed = false;
    let stop: (() => void) | undefined;

    const start = async () => {
      try {
        const unsubscribe = await vpn.onEvent((message) => {
          if (closed) return;
          const event = message as VpnEvent;
          try {
            switch (event.event) {
              case "profiles-changed":
                loadProfiles();
                break;
              case "sessions":
                setStatuses(event.payload);
                break;
              case "conn-status": {
                const snapshot = event.payload;
                statuses.update((current) => new Map(current).set(snapshot.id, snapshot));
                break;
              }
            }
            onEvent?.(event);
          } catch (error) {
            syncError.set(error);
          }
        });
        if (closed) {
          unsubscribe();
          return;
        }
        stop = unsubscribe;
        load();
      } catch (error) {
        if (!closed) syncError.set(error);
      }
    };
    void start();

    return () => {
      if (closed) return;
      closed = true;
      stop?.();
    };
  }

  return {
    profiles: profiles as Accessor<readonly Profile[]>,
    statuses: statuses as Accessor<ReadonlyMap<string, Snapshot>>,
    masterStatus: masterStatus as Accessor<MasterStatus | null>,
    locked,
    syncError: syncError as Accessor<unknown>,
    load,
    saveProfile,
    deleteProfile,
    connect,
    disconnect,
    disconnectAll,
    lock,
    unlock,
    subscribe,
  };
}

/** Call from a component. The subscription ends when the component goes away. */
export function useVpnStore(onEvent?: (event: VpnEvent) => void) {
  const store = createVpnStore();
  effect(() => store.subscribe(onEvent));
  return store;
}
