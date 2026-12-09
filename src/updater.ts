import { signal } from "nsh";
import {
  checkForUpdate,
  downloadUpdate,
  installAndRestart,
  type AppUpdate,
} from "nsh/updater";
import { Vpn } from "vanta-native";
import { getLocale } from "./i18n";
import type { Snapshot } from "./types";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const VPN_STOP_TIMEOUT_MS = 20_000;
const VPN_STATUS_INTERVAL_MS = 200;

type UpdateFailure = "checkFailed" | "vpnStopFailed" | "installFailed";

type UpdateStatus =
  | { phase: "idle" | "current"; update: null }
  | { phase: "checking"; update: AppUpdate | null }
  | { phase: "available" | "stoppingVpn" | "installing"; update: AppUpdate }
  | { phase: "downloading"; update: AppUpdate; percent: number | null }
  | { phase: "error"; update: AppUpdate | null; reason: UpdateFailure };

const status = signal<UpdateStatus>({ phase: "idle", update: null });

export const updateStatus = () => status();

export function updateBusy(): boolean {
  const { phase } = status();
  return phase === "checking" || phase === "stoppingVpn" ||
    phase === "downloading" || phase === "installing";
}

export async function checkUpdate(options: { quiet?: boolean } = {}): Promise<void> {
  if (updateBusy()) return;

  const previous = status();
  status.set({ phase: "checking", update: previous.update });
  try {
    const update = await checkForUpdate({ locale: getLocale() });
    status.set(update ? { phase: "available", update } : { phase: "current", update: null });
  } catch {
    // Only a successful check can confirm which update nsh will download.
    if (options.quiet) {
      status.set(previous.update ? { phase: "idle", update: null } : previous);
      return;
    }
    status.set({ phase: "error", update: null, reason: "checkFailed" });
  }
}

/** Start from the app root. Call the returned function when the root closes. */
export function startUpdateChecks(): () => void {
  const check = () => void checkUpdate({ quiet: true });
  check();
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  return () => clearInterval(timer);
}

function vpnSessionsStopped(): boolean {
  const sessions = Vpn.statuses() as Snapshot[];
  return sessions.every(({ phase }) => phase === "disconnected" || phase === "error");
}

async function waitForVpnStop(): Promise<boolean> {
  const deadline = Date.now() + VPN_STOP_TIMEOUT_MS;
  while (!vpnSessionsStopped()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return false;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, Math.min(VPN_STATUS_INTERVAL_MS, remaining));
    });
  }
  return true;
}

/** Call after the user confirms that Vanta can disconnect the VPN. */
export async function installUpdate(confirmedVersion?: string): Promise<void> {
  const { update } = status();
  if (updateBusy() || !update?.canInstall) return;
  if (confirmedVersion !== undefined && update.version !== confirmedVersion) return;

  const fail = (reason: UpdateFailure) => status.set({ phase: "error", update, reason });
  status.set({ phase: "stoppingVpn", update });
  try {
    Vpn.disconnectAll();
    if (!(await waitForVpnStop())) {
      fail("vpnStopFailed");
      return;
    }
  } catch {
    fail("vpnStopFailed");
    return;
  }

  status.set({ phase: "downloading", update, percent: null });
  try {
    await downloadUpdate(({ received, total }) => {
      const percent = total && total > 0 ? Math.min(100, Math.floor(received / total * 100)) : null;
      status.set({ phase: "downloading", update, percent });
    });

    // A user can start another connection during the download.
    if (!vpnSessionsStopped()) {
      fail("vpnStopFailed");
      return;
    }

    status.set({ phase: "installing", update });
    await installAndRestart();
  } catch {
    fail("installFailed");
  }
}
