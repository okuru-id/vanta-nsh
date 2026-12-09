import {
  computed,
  effect,
  platform,
  signal,
  split,
  Text,
  View,
  type JSX,
} from "nsh";
import { Button as BaseButton } from "nsh/base";
import { t } from "./i18n";
import { KindIcon } from "./KindIcon";
import type { Kind, RequiredApp } from "./types";
import { Badge, Button, Card } from "./ui";
import { Vpn } from "vanta-native";

export interface ConnectionKindPickerProps {
  /** Optional controlled map of required apps keyed by connection kind. */
  apps?: Partial<Record<Kind, RequiredApp>>;
  /** Optional controlled kind currently being installed. */
  installing?: Kind | "";
  /** Includes plain terminal SSH alongside the six VPN kinds when true (default false). */
  includeSsh?: boolean;
  /** Called when the user selects a connection kind. */
  onPick: (kind: Kind) => void;
  /** Optional override for installing a missing package; defaults to `Vpn.installApp`. */
  onInstall?: (app: RequiredApp) => void | Promise<void>;
  /** Additional classes for the root container. */
  class?: string;
  /** Identifier for UI tests. */
  testID?: string;
}

const ALL_VPN_KINDS: readonly Exclude<Kind, "ssh">[] = [
  "fortigate",
  "ssh_exit",
  "wireguard",
  "openvpn",
  "tailscale",
  "netbird",
];

function supportsConnectionKind(kind: Kind): boolean {
  return platform.os !== "macos" || kind === "ssh" || kind === "tailscale" || kind === "netbird";
}

function kindLabel(kind: Kind): string {
  switch (kind) {
    case "fortigate":
      return "FortiGate";
    case "ssh_exit":
      return t("kind.ssh_exit.label");
    case "ssh":
      return "SSH";
    case "wireguard":
      return "WireGuard";
    case "openvpn":
      return "OpenVPN";
    case "tailscale":
      return "Tailscale";
    case "netbird":
      return "NetBird";
  }
}

function kindDescription(kind: Kind): string {
  switch (kind) {
    case "fortigate": {
      const program = platform.os === "linux" ? "openfortivpn" : "sing-box";
      return t("kind.fortigate.desc", { program });
    }
    case "ssh_exit":
      return t("kind.ssh_exit.desc");
    case "ssh":
      return t("kind.ssh.desc");
    case "wireguard":
      return t("kind.wireguard.desc");
    case "openvpn":
      return t("kind.openvpn.desc");
    case "tailscale":
      return t("kind.tailscale.desc");
    case "netbird":
      return t("kind.netbird.desc");
  }
}

function toAppMap(list: readonly RequiredApp[]): Partial<Record<Kind, RequiredApp>> {
  const map: Partial<Record<Kind, RequiredApp>> = {};
  for (const app of list) {
    map[app.kind] = app;
  }
  return map;
}

/** Displays connection types, checks `Vpn.requiredApps`, and installs missing packages via `Vpn.installApp`. */
export function ConnectionKindPicker(props: ConnectionKindPickerProps): JSX.Element {
  const [local] = split(props, [
    "apps",
    "installing",
    "includeSsh",
    "onPick",
    "onInstall",
    "class",
    "testID",
  ]);

  const ownedApps = signal<Partial<Record<Kind, RequiredApp>>>({});
  const ownedInstalling = signal<Kind | "">("");
  const loadError = signal<string | null>(null);
  const loadingApps = signal(false);
  const installError = signal<string | null>(null);
  const installNotice = signal<string | null>(null);

  const activeApps = () => (local.apps !== undefined ? local.apps : ownedApps());
  const activeInstalling = () =>
    local.installing !== undefined ? local.installing : ownedInstalling();

  const availableKinds = computed<Kind[]>(() => {
    const supportedVpn = ALL_VPN_KINDS.filter(supportsConnectionKind);
    return local.includeSsh ? ["ssh", ...supportedVpn] : [...supportedVpn];
  });

  const unavailableKinds = computed<Kind[]>(() =>
    ALL_VPN_KINDS.filter((kind) => !supportsConnectionKind(kind)),
  );

  const refreshApps = async () => {
    loadingApps.set(true);
    loadError.set(null);
    try {
      const list = (await Promise.resolve(Vpn.requiredApps())) as RequiredApp[];
      ownedApps.set(toAppMap(Array.isArray(list) ? list : []));
    } catch (error) {
      loadError.set(error instanceof Error ? error.message : String(error));
    } finally {
      loadingApps.set(false);
    }
  };

  effect(() => {
    if (local.apps === undefined) {
      void refreshApps();
    }
  });

  const handleInstall = async (app: RequiredApp) => {
    if (activeInstalling()) return;
    if (local.onInstall) {
      await local.onInstall(app);
      return;
    }

    ownedInstalling.set(app.kind);
    installError.set(null);
    installNotice.set(null);
    try {
      const installed = await Vpn.installApp(app.kind);
      if (installed) {
        installNotice.set(t("kind_picker.installed_notice", { name: app.package }));
        await refreshApps();
      } else {
        installNotice.set(t("kind_picker.browser_notice"));
      }
    } catch (error) {
      installError.set(error instanceof Error ? error.message : String(error));
    } finally {
      ownedInstalling.set("");
    }
  };

  return (
    <View
      testID={local.testID}
      role="region"
      accessibilityLabel={t("kind_picker.title")}
      class={["gap-4 rounded-xl border border-border bg-card p-6", local.class]
        .filter(Boolean)
        .join(" ")}
    >
      <View class="gap-1">
        <Text role="header" accessibilityLevel={2} class="text-xl font-bold text-card-foreground">
          {t("kind_picker.title")}
        </Text>
        <Text class="text-sm leading-relaxed text-muted-foreground">
          {platform.os === "linux"
            ? t("kind_picker.subtitle_linux")
            : t("kind_picker.subtitle_other")}
        </Text>
      </View>

      <If when={loadError()}>
        {(err) => (
          <View
            role="alert"
            accessibilityLiveRegion="assertive"
            class="flex-row items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5"
          >
            <Text class="flex-1 text-xs text-destructive">
              {t("kind_picker.load_failed", { error: err() })}
            </Text>
            <Button
              size="sm"
              variant="outline"
              disabled={loadingApps()}
              label={t("common.retry")}
              onPress={() => {
                void refreshApps();
              }}
            />
          </View>
        )}
      </If>

      <If when={installError()}>
        {(err) => (
          <View
            role="alert"
            accessibilityLiveRegion="assertive"
            class="flex-row items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5"
          >
            <Text class="flex-1 text-xs text-destructive">{err()}</Text>
            <Button
              size="sm"
              variant="ghost"
              accessibilityLabel={t("common.dismiss")}
              label="×"
              onPress={() => installError.set(null)}
            />
          </View>
        )}
      </If>

      <If when={installNotice()}>
        {(notice) => (
          <View
            accessibilityLiveRegion="polite"
            class="flex-row items-center justify-between gap-3 rounded-lg border border-border bg-muted px-3.5 py-2.5"
          >
            <Text class="flex-1 text-xs text-foreground">{notice()}</Text>
            <Button
              size="sm"
              variant="ghost"
              accessibilityLabel={t("common.dismiss")}
              label="×"
              onPress={() => installNotice.set(null)}
            />
          </View>
        )}
      </If>

      <View class="flex-row flex-wrap gap-3">
        <Each of={availableKinds()}>
          {(kind) => {
            const app = () => activeApps()[kind()];
            const isInstallingThis = () => activeInstalling() === kind();
            const isBusyAny = () => Boolean(activeInstalling());

            return (
              <Card class="min-w-[240px] flex-1 basis-[280px] justify-between gap-3 p-4 shadow-none transition-colors hover:border-primary/60">
                <BaseButton
                  accessibilityLabel={kindLabel(kind())}
                  accessibilityHint={kindDescription(kind())}
                  onPress={() => local.onPick(kind())}
                  class="items-start gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 active:opacity-80"
                >
                  <View class="size-9 items-center justify-center rounded-[10px] bg-secondary">
                    <KindIcon kind={kind()} class="size-4" />
                  </View>
                  <Text class="text-sm font-semibold text-card-foreground">
                    {kindLabel(kind())}
                  </Text>
                  <Text class="text-xs leading-relaxed text-muted-foreground">
                    {kindDescription(kind())}
                  </Text>
                </BaseButton>

                <If when={app()}>
                  {(requiredApp) => (
                    <View class="pt-1">
                      <If
                        when={requiredApp().installed}
                        else={
                          <Button
                            size="sm"
                            variant="outline"
                            busy={isInstallingThis()}
                            disabled={isBusyAny()}
                            accessibilityLabel={
                              isInstallingThis()
                                ? t("kind_picker.installing_pkg", { name: requiredApp().package })
                                : t("kind_picker.install_pkg", { name: requiredApp().package })
                            }
                            label={
                              isInstallingThis()
                                ? t("kind_picker.installing_pkg", { name: requiredApp().package })
                                : t("kind_picker.install_pkg", { name: requiredApp().package })
                            }
                            onPress={() => {
                              void handleInstall(requiredApp());
                            }}
                          />
                        }
                      >
                        <View class="h-8 flex-row items-center gap-1.5">
                          <Text class="text-xs font-semibold text-primary">✓</Text>
                          <Text class="text-xs text-muted-foreground">
                            {t("kind_picker.installed_pkg", { name: requiredApp().package })}
                          </Text>
                        </View>
                      </If>
                    </View>
                  )}
                </If>
              </Card>
            );
          }}
        </Each>
      </View>

      <If when={unavailableKinds().length > 0}>
        <View class="gap-3 border-t border-border pt-5">
          <View class="gap-1">
            <Text role="header" accessibilityLevel={3} class="text-sm font-semibold text-foreground">
              {t("kind_picker.unavailable_title")}
            </Text>
            <Text class="text-xs leading-relaxed text-muted-foreground">
              {t("kind_picker.unavailable_desc")}
            </Text>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <Each of={unavailableKinds()}>
              {(kind) => (
                <View class="min-w-[220px] flex-1 flex-row items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                  <View class="flex-row items-center gap-2">
                    <KindIcon kind={kind()} class="size-4" />
                    <Text class="text-sm text-foreground">{kindLabel(kind())}</Text>
                  </View>
                  <Badge variant="outline" label={t("kind_picker.not_supported")} />
                </View>
              )}
            </Each>
          </View>
        </View>
      </If>
    </View>
  );
}
