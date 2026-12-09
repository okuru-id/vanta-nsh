import { appInfo, openUrl, signal, Text, View, type JSX } from "nsh";
import { Progress } from "nsh/base";
import { getLocale, t } from "./i18n";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog } from "./ui";
import { checkUpdate, installUpdate, updateBusy, updateStatus } from "./updater";

const labels = {
  title: { en: "About Vanta", id: "Tentang Vanta" },
  version: { en: "Version {version}", id: "Versi {version}" },
  check: { en: "Check for updates", id: "Cek pembaruan" },
  checking: { en: "Checking for updates…", id: "Memeriksa pembaruan…" },
  current: { en: "No update is available.", id: "Belum ada pembaruan." },
  available: { en: "Version {version} is available.", id: "Versi {version} tersedia." },
  later: { en: "Later", id: "Nanti" },
  install: { en: "Install update", id: "Pasang pembaruan" },
  download: { en: "Open download link", id: "Buka tautan unduhan" },
  confirm: { en: "Install version {version}?", id: "Pasang versi {version}?" },
  confirmDescription: {
    en: "Vanta will disconnect the VPN sessions that its helper manages. Vanta will restart after installation.",
    id: "Vanta akan memutus sesi VPN yang dikelola helper. Vanta akan mulai ulang setelah pemasangan.",
  },
  stoppingVpn: { en: "Disconnecting VPN sessions…", id: "Memutus sesi VPN…" },
  downloading: { en: "Downloading update…", id: "Mengunduh pembaruan…" },
  downloadPercent: { en: "Download {percent}% complete", id: "Unduhan {percent}% selesai" },
  installing: { en: "Installing update…", id: "Memasang pembaruan…" },
  checkFailed: { en: "Could not check for updates.", id: "Gagal memeriksa pembaruan." },
  vpnStopFailed: {
    en: "Vanta could not confirm that all VPN sessions stopped. Try again.",
    id: "Vanta belum dapat memastikan semua sesi VPN berhenti. Coba lagi.",
  },
  installFailed: { en: "Could not install the update.", id: "Gagal memasang pembaruan." },
  linkFailed: { en: "Could not open the download link.", id: "Gagal membuka tautan unduhan." },
};

// Use the local text until the locale files contain these keys.
function label(name: keyof typeof labels, params?: Record<string, string | number>): string {
  const key = `update.${name}`;
  const translated = t(key, params);
  if (translated !== key) return translated;

  let fallback = labels[name][getLocale()];
  for (const [param, value] of Object.entries(params ?? {})) {
    fallback = fallback.replaceAll(`{${param}}`, String(value));
  }
  return fallback;
}

function updateMessage(): string {
  const state = updateStatus();
  switch (state.phase) {
    case "idle":
    case "available":
      return "";
    case "error":
      return label(state.reason);
    case "downloading":
      return state.percent === null
        ? label("downloading")
        : label("downloadPercent", { percent: state.percent });
    default:
      return label(state.phase);
  }
}

const dismissedVersion = signal<string | null>(null);

export function AboutUpdate(props: { class?: string } = {}): JSX.Element {
  const { version } = appInfo();
  const confirmedVersion = signal<string | null>(null);
  const failedUrl = signal<string | null>(null);
  const update = () => updateStatus().update;
  const notice = () => {
    const version = update()?.version;
    return version && version !== dismissedVersion() && !updateBusy()
      ? label("available", { version })
      : "";
  };
  const progress = () => {
    const state = updateStatus();
    return state.phase === "downloading" ? state.percent : null;
  };

  function manualCheck(): void {
    dismissedVersion.set(null);
    failedUrl.set(null);
    void checkUpdate();
  }

  async function openDownload(): Promise<void> {
    const candidate = update();
    if (updateBusy() || !candidate || candidate.canInstall) return;
    failedUrl.set(null);
    try {
      const { opened } = await openUrl(candidate.url);
      if (!opened) failedUrl.set(candidate.url);
    } catch {
      failedUrl.set(candidate.url);
    }
  }

  return (
    <Card class={props.class}>
      <CardHeader>
        <CardTitle>{label("title")}</CardTitle>
        {version && <CardDescription>{label("version", { version })}</CardDescription>}
      </CardHeader>
      <CardContent class="gap-3">
        {!!notice() && (
          <View class="flex-row flex-wrap items-center gap-2">
            <Text class="text-sm text-foreground" accessibilityLiveRegion="polite">{notice()}</Text>
            <Button variant="ghost" size="sm" label={label("later")}
              onPress={() => dismissedVersion.set(update()?.version ?? null)} />
          </View>
        )}
        {!!updateMessage() && (
          <Text class={updateStatus().phase === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            accessibilityLiveRegion={updateStatus().phase === "downloading" ? "none" : "polite"}>
            {updateMessage()}
          </Text>
        )}
        {updateStatus().phase === "downloading" && (
          <Progress value={progress() ?? undefined} indeterminate={progress() === null}
            accessibilityLabel={label("downloading")}
            trackClass="h-2 overflow-hidden rounded-full bg-muted"
            indicatorClass={progress() === null ? "h-2 w-1/3 rounded-full bg-primary" : "h-2 rounded-full bg-primary"} />
        )}
        {failedUrl() === update()?.url && (
          <Text class="text-sm text-destructive" accessibilityLiveRegion="polite">{label("linkFailed")}</Text>
        )}
        <View class="flex-row flex-wrap gap-2">
          <Button variant="outline" label={label("check")} disabled={updateBusy()} onPress={manualCheck} />
          {update()?.canInstall && (
            <Button label={label("install")} disabled={updateBusy()}
              onPress={() => confirmedVersion.set(update()?.version ?? null)} />
          )}
          {update() && !update()?.canInstall && (
            <Button label={label("download")} disabled={updateBusy()} onPress={openDownload} />
          )}
        </View>
      </CardContent>
      <ConfirmDialog
        open={confirmedVersion() !== null}
        busy={updateBusy()}
        title={label("confirm", { version: confirmedVersion() ?? "" })}
        description={label("confirmDescription")}
        confirmLabel={label("install")}
        cancelLabel={t("common.cancel")}
        onCancel={() => confirmedVersion.set(null)}
        onConfirm={() => {
          const version = confirmedVersion();
          confirmedVersion.set(null);
          if (version) void installUpdate(version);
        }}
      />
    </Card>
  );
}
