interface ProfileBase {
  id: string;
  name: string;
  auto_reconnect: boolean;
  group: string;
}

export interface FortiProfile extends ProfileBase {
  kind: "fortigate";
  host: string;
  port: number;
  username: string;
  trusted_certs: string[];
  set_routes: boolean;
  set_dns: boolean;
  pppd_use_peerdns: boolean;
  exit_node: boolean;
}

export type SshAuth = "password" | "key";

export interface SshProfile extends ProfileBase {
  kind: "ssh" | "ssh_exit";
  host: string;
  user: string;
  port: number;
  auth: SshAuth;
  key_path: string;
}

export interface TailscaleProfile extends ProfileBase {
  kind: "tailscale";
  account_id: string;
  login_server: string;
  hostname: string;
  exit_node: string;
  exit_node_allow_lan: boolean;
  accept_routes: boolean;
  accept_dns: boolean;
}

export interface WgProfile extends ProfileBase {
  kind: "wireguard";
  config: string;
}

export interface OvpnProfile extends ProfileBase {
  kind: "openvpn";
  config: string;
  username: string;
}

export interface NbProfile extends ProfileBase {
  kind: "netbird";
  management_url: string;
  nb_profile: string;
  hostname: string;
}

export type Profile = FortiProfile | SshProfile | TailscaleProfile | WgProfile | OvpnProfile | NbProfile;
export type Kind = Profile["kind"];

export interface Imported {
  profile: FortiProfile | WgProfile | OvpnProfile;
  password: string | null;
  warnings: string[];
}

export interface MasterStatus {
  enabled: boolean;
  unlocked: boolean;
}

export type KvEntries = Record<string, string>;

export type Phase = "disconnected" | "connecting" | "connected" | "reconnecting" | "disconnecting" | "error";

export interface Snapshot {
  id: string;
  phase: Phase;
  message: string;
}

export interface ConnLog {
  id: string;
  kind: string;
  line: string;
}

export interface RequiredApp {
  kind: Exclude<Kind, "ssh">;
  package: string;
  installed: boolean;
}

export interface NbStatus {
  installed: boolean;
  state: string;
  profile: string;
  ip: string;
  fqdn: string;
  peers_connected: number;
  peers_total: number;
  error: string;
}

export interface ExitNode {
  name: string;
  ip: string;
  online: boolean;
}

export interface TsStatus {
  installed: boolean;
  state: string;
  ips: string[];
  dns_name: string;
  current_exit: string;
  exit_nodes: ExitNode[];
  error: string;
}

export interface TailAccount {
  id: string;
  nickname: string;
  tailnet: string;
  account: string;
  selected: boolean;
}

export type VpnEvent =
  | { event: "conn-status"; payload: Snapshot }
  | { event: "sessions"; payload: Snapshot[] }
  | { event: "profiles-changed"; payload: null }
  | { event: "conn-log"; payload: ConnLog }
  | { event: "auth-url"; payload: string }
  | { event: "ts-changed"; payload: null };

export interface TunnelRoute {
  dst: string;
  dev: string;
}

export interface TunnelStats {
  rx: number;
  tx: number;
  routes: TunnelRoute[];
}

export type ResolveHostResult = string | null;
