import { computed, Text, View, type JSX } from "nsh";
import type { WgProfile } from "./types";
import { Advanced, ImportConfig, ProfileForm, Reconnect, SecretField, TextField, t, type ProfileFormProps } from "./Advanced";

type Section = "Interface" | "Peer";

export function extractPrivateKey(config: string): { config: string; secret?: string } {
  let secret: string | undefined;
  const clean = config.replace(/^[\t ]*PrivateKey[\t ]*=([^\r\n]*)(?:\r?\n|$)/gim, (_line, value: string) => {
    secret ??= value.trim() || undefined;
    return "";
  });
  return { config: clean, secret };
}

export function wireguardHook(config: string): string | undefined {
  return config.match(/^[\t ]*(PreUp|PostUp|PreDown|PostDown)[\t ]*=/im)?.[1];
}

function locateField(lines: string[], section: Section, key: string) {
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `[${section.toLowerCase()}]`);
  const next = start < 0 ? -1 : lines.findIndex((line, index) => index > start && line.trimStart().startsWith("["));
  const end = next < 0 ? lines.length : next;
  const pattern = new RegExp(`^\\s*${key}\\s*=(.*)$`, "i");
  const index = start < 0 ? -1 : lines.findIndex((line, index) => index > start && index < end && pattern.test(line));
  return { start, end, index, pattern };
}

export function readWireguardField(config: string, section: Section, key: string): string {
  const lines = config.split(/\r?\n/);
  const { index, pattern } = locateField(lines, section, key);
  return index < 0 ? "" : lines[index].match(pattern)?.[1].trim() ?? "";
}

export function setWireguardField(config: string, section: Section, key: string, text: string): string {
  const eol = config.includes("\r\n") ? "\r\n" : "\n";
  const lines = config ? config.split(/\r?\n/) : [];
  const { start, end, index } = locateField(lines, section, key);
  const value = text.trim();
  if (!value) {
    if (index >= 0) lines.splice(index, 1);
  } else if (index >= 0) {
    lines[index] = `${key} = ${value}`;
  } else if (start < 0) {
    if (section === "Interface") {
      lines.unshift("[Interface]", `${key} = ${value}`, "");
    } else {
      if (lines.length && lines[lines.length - 1]) lines.push("");
      lines.push("[Peer]", `${key} = ${value}`, "");
    }
  } else {
    let insert = end;
    while (insert > start + 1 && !lines[insert - 1].trim()) insert--;
    lines.splice(insert, 0, `${key} = ${value}`);
  }
  return lines.join(eol);
}

export type WireguardFormProps = ProfileFormProps<WgProfile>;

export function WireguardForm(props: WireguardFormProps): JSX.Element {
  const raw = computed(() => extractPrivateKey(props.profile.config));
  const profile = computed(() => ({ ...props.profile, config: raw().config }));
  const secret = () => props.secret || raw().secret || "";
  const update = (patch: Partial<WgProfile>, key = secret()) =>
    props.onChange({ ...profile(), ...patch }, key);
  const read = (section: Section, key: string) => readWireguardField(raw().config, section, key);
  const write = (section: Section, key: string, value: string) =>
    update({ config: setWireguardField(raw().config, section, key, value) });
  const peerCount = () => raw().config.match(/^[\t ]*\[Peer\][\t ]*\r?$/gim)?.length ?? 0;
  const validationError = () => {
    const hook = wireguardHook(raw().config);
    return hook ? t("forms.unsupportedDirective", { name: hook }) : undefined;
  };

  return (
    <ProfileForm profile={profile()} secret={secret()} onChange={props.onChange} onSave={props.onSave}
      validationError={validationError()}>
      <View class="gap-2">
        <Text class="text-sm font-semibold text-foreground">{t("forms.wgInterface")}</Text>
        <SecretField label={t("forms.privateKey")} value={secret()} onChange={({ value }) => update({}, value)} />
        <TextField label={t("forms.address")} placeholder="10.0.0.2/32" value={read("Interface", "Address")}
          onChange={({ value }) => write("Interface", "Address", value)} />
        <TextField label={t("forms.dns")} placeholder="1.1.1.1" hint={t("forms.wgDnsHint")} value={read("Interface", "DNS")}
          onChange={({ value }) => write("Interface", "DNS", value)} />
      </View>
      <View class="gap-2">
        <Text class="text-sm font-semibold text-foreground">{t("forms.wgPeer")}</Text>
        {peerCount() > 1 && <Text class="text-xs text-muted-foreground">{t("forms.wgPeersHint", { count: peerCount() })}</Text>}
        <TextField label={t("forms.publicKey")} value={read("Peer", "PublicKey")}
          onChange={({ value }) => write("Peer", "PublicKey", value)} />
        <TextField label={t("forms.endpoint")} placeholder="vpn.example.com:51820" value={read("Peer", "Endpoint")}
          onChange={({ value }) => write("Peer", "Endpoint", value)} />
        <TextField label={t("forms.allowedIps")} placeholder="10.0.0.0/24" hint={t("forms.wgAllowedHint")}
          value={read("Peer", "AllowedIPs")} onChange={({ value }) => write("Peer", "AllowedIPs", value)} />
        <TextField label={t("forms.keepalive")} placeholder="25" hint={t("forms.keepaliveHint")} keyboardType="number-pad"
          value={read("Peer", "PersistentKeepalive")} onChange={({ value }) => write("Peer", "PersistentKeepalive", value)} />
      </View>
      <Reconnect checked={props.profile.auto_reconnect} onChange={(auto_reconnect) => update({ auto_reconnect })} />
      <Advanced>
        <SecretField label={t("forms.presharedKey")} value={read("Peer", "PresharedKey")}
          onChange={({ value }) => write("Peer", "PresharedKey", value)} />
        <TextField label={t("forms.mtu")} placeholder="1420" keyboardType="number-pad" value={read("Interface", "MTU")}
          onChange={({ value }) => write("Interface", "MTU", value)} />
        <TextField label={t("forms.listenPort")} placeholder="51820" keyboardType="number-pad" value={read("Interface", "ListenPort")}
          onChange={({ value }) => write("Interface", "ListenPort", value)} />
        <TextField
          label={t("forms.wgRaw")}
          hint={t("forms.wgRawHint")}
          value={raw().config}
          multiline
          class="h-40 font-mono"
          invalid={Boolean(validationError())}
          onChange={({ value }) => {
            const extracted = extractPrivateKey(value);
            update({ config: extracted.config }, extracted.secret ?? secret());
          }}
        />
      </Advanced>
      <ImportConfig profile={props.profile} onChange={props.onChange}
        filters={[{ name: t("forms.wgRaw"), extensions: ["conf"] }]} />
    </ProfileForm>
  );
}
