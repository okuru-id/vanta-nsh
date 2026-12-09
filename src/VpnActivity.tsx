import { computed, effect, Scroll, signal, Text, View, type JSX } from "nsh";
import { Vpn } from "vanta-native";
import { errorMessage } from "./Advanced";
import { kindLabel, phaseLabel, profileEndpoint } from "./ConnectionTable";
import { KindIcon } from "./KindIcon";
import { getLocale, t } from "./i18n";
import type { ConnLog, Phase, Profile, TunnelStats } from "./types";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Select } from "./ui";

export interface LogLine extends ConnLog {
  time: number;
}

export function LogPanel(props: {
  lines: readonly LogLine[];
  profiles: readonly Profile[];
  profileId?: string;
  onClear: (profileId?: string) => void;
}): JSX.Element {
  const filter = signal("");
  const selected = () => props.profileId ?? filter();
  const lines = () => props.lines.filter((line) => !selected() || line.id === selected());
  const sources = () => new Map(props.profiles.map((profile) => [profile.id, profile.name]));

  return (
    <View class="flex-1 gap-3">
      <View class="flex-row flex-wrap items-center gap-3">
        {props.profileId === undefined && (
          <Select class="w-52" accessibilityLabel={t("log.filter")} value={filter()}
            items={[
              { value: "", title: t("log.all") },
              ...props.profiles.map(({ id, name }) => ({ value: id, title: name })),
            ]}
            onChange={({ value }) => filter.set(value ?? "")} />
        )}
        <Button variant="outline" label={t("log.clear")} disabled={!lines().length}
          onPress={() => props.onClear(props.profileId)} />
      </View>
      <Scroll class="flex-1 rounded-md border border-border bg-card" contentClass="gap-1 p-3"
        accessibilityLabel={t("shell.logs")}>
        {lines().length === 0 && <Text class="text-sm text-muted-foreground">{t("log.empty")}</Text>}
        <Each of={lines()}>{(line) => (
          <Text class="font-mono text-xs text-foreground">
            {`${new Date(line().time).toLocaleTimeString(getLocale())}  ${sources().get(line().id) || line().kind || line().id}  ${line().line}`}
          </Text>
        )}</Each>
      </Scroll>
    </View>
  );
}

interface ActiveVpnProps {
  active: readonly Profile[];
  phaseOf: (profile: Profile) => Phase;
  messageFor: (profile: Profile) => string;
  addressFor: (profile: Profile) => string;
  durationFor: (profile: Profile) => string;
  busy: boolean;
  onDisconnect: (profile: Profile) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
}

function endpointHost(profile: Profile): string {
  if (profile.kind === "fortigate" || profile.kind === "ssh_exit") return profile.host.trim();
  if (profile.kind !== "wireguard" && profile.kind !== "openvpn") return "";
  const endpoint = profileEndpoint(profile);
  return endpoint.match(/^\[([^\]]+)\]/)?.[1] ?? endpoint.replace(/:\d+$/, "");
}

export function ActiveVpn(props: ActiveVpnProps): JSX.Element {
  const stats = signal<TunnelStats | null>(null);
  const statsError = signal("");
  const resolved = signal<string | null>(null);
  const active = computed(() => props.active.length > 0);
  const primary = () => props.active.find((profile) => props.phaseOf(profile) === "connected") ?? props.active[0];
  const host = computed(() => {
    const profile = primary();
    return profile ? endpointHost(profile) : "";
  });
  let sampling = false;

  effect(() => {
    if (!active()) return;
    let stopped = false;
    const sample = async () => {
      if (sampling) return;
      sampling = true;
      try {
        const value = await Vpn.tunnelStats() as TunnelStats;
        if (!stopped) {
          stats.set(value);
          statsError.set("");
        }
      } catch (error) {
        if (!stopped) statsError.set(errorMessage(error));
      } finally {
        sampling = false;
      }
    };
    void sample();
    const timer = setInterval(sample, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
      stats.set(null);
      statsError.set("");
    };
  });

  effect(() => {
    const name = host();
    resolved.set(null);
    if (!name) return;
    let stopped = false;
    void Promise.resolve().then(() => Vpn.resolveHost(name)).then((ip) => {
      if (!stopped) resolved.set(ip);
    }, () => {});
    return () => { stopped = true; };
  });

  return (
    <View class="gap-4">
      <If when={!active()}>
        <Card>
          <CardHeader><CardTitle>{t("phase.disconnected")}</CardTitle></CardHeader>
        </Card>
      </If>
      <Each of={props.active}>{(profile) => {
        const phase = () => props.phaseOf(profile());
        return (
          <Card>
            <CardHeader class="flex-row flex-wrap items-center gap-3">
              <KindIcon kind={profile().kind} />
              <CardTitle>{profile().name}</CardTitle>
              <Badge variant={phase() === "connected" ? "default" : "outline"} label={phaseLabel(phase())} />
            </CardHeader>
            <CardContent class="gap-3">
              <View class="flex-row flex-wrap items-center gap-3">
                <Text class="text-sm text-foreground">{kindLabel(profile().kind)}</Text>
                <Text class="font-mono text-sm text-muted-foreground">{props.addressFor(profile())}</Text>
                {profile().id === primary()?.id && !!resolved() && (
                  <Text class="font-mono text-sm text-muted-foreground">{resolved()}</Text>
                )}
                {phase() === "connected" && (
                  <Text class="font-mono text-sm text-foreground">{props.durationFor(profile())}</Text>
                )}
              </View>
              {!!props.messageFor(profile()) && (
                <Text class="text-sm text-muted-foreground">{props.messageFor(profile())}</Text>
              )}
              <Button class="self-start" variant="outline" label={t("connections.disconnect")}
                disabled={props.busy || phase() === "disconnecting"} onPress={() => props.onDisconnect(profile())} />
            </CardContent>
          </Card>
        );
      }}</Each>
      <If when={active()}>
        <Card>
          <CardHeader><CardTitle>{t("vpn.tunnel_stats")}</CardTitle></CardHeader>
          <CardContent class="gap-2">
            {statsError() ? (
              <Text class="text-sm text-destructive" accessibilityLiveRegion="polite">{statsError()}</Text>
            ) : stats() ? (
              <>
                <View class="flex-row flex-wrap gap-5">
                  <Text class="text-sm text-foreground">{t("vpn.received", { bytes: formatBytes(stats()!.rx) })}</Text>
                  <Text class="text-sm text-foreground">{t("vpn.sent", { bytes: formatBytes(stats()!.tx) })}</Text>
                </View>
                <Each of={stats()?.routes ?? []}>{(route) => (
                  <Text class="font-mono text-xs text-muted-foreground">{`${route().dst}  ${route().dev}`}</Text>
                )}</Each>
              </>
            ) : <Text class="text-sm text-muted-foreground">{t("shell.loading")}</Text>}
          </CardContent>
        </Card>
      </If>
    </View>
  );
}
