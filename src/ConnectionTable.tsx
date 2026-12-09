import {
  Clipboard,
  computed,
  locale,
  signal,
  split,
  Text,
  View,
  type JSX,
} from "nsh";
import {
  Button as BaseButton,
  DataTable,
  Menu,
  MenuItem,
  MenuSeparator,
  type DataTableCell,
  type DataTableColumn,
  type DataTableContextMenu,
  type DataTableHeaderCell,
  type DataTablePress,
  type DataTableRef,
} from "nsh/base";
import {
  isAvailable as isDesktopAvailable,
  Menu as DesktopMenu,
  type MenuItem as DesktopMenuItem,
} from "nsh/desktop";
import { Vpn } from "vanta-native";
import { t } from "./i18n";
import { KindIcon } from "./KindIcon";
import { useVpnStore } from "./store";
import type { Kind, Phase, Profile, Snapshot } from "./types";
import { Badge, Button, ConfirmDialog, Select, type SelectItem } from "./ui";

const KEY_FAVORITES = "vanta-favorites";
const KEY_FOLDED = "vanta-folded-groups";
const KEY_HIDE_ENDPOINTS = "vanta-hide-endpoints";
const MASK = "••••••••••";

const VPN_KINDS: readonly Exclude<Kind, "ssh">[] = [
  "fortigate",
  "ssh_exit",
  "wireguard",
  "openvpn",
  "tailscale",
  "netbird",
];

type TableRowItem =
  | { rowKind: "group"; group: string; count: number; folded: boolean }
  | { rowKind: "profile"; profile: Profile };

interface TableRowData {
  id: string;
  connection: string;
  type: string;
  endpoint: string;
  status: string;
  lastUsed: string;
  actions: string;
}

export interface ConnectionTableProps {
  /** Profiles to display; when omitted, reads `profiles()` from `useVpnStore`. */
  profiles?: readonly Profile[];
  /** Optional shared VPN store from `useVpnStore`. */
  store?: ReturnType<typeof useVpnStore>;
  /** Resolves the connection phase for a profile; defaults to store `statuses()`. */
  phaseOf?: (profile: Profile) => Phase;
  /** Disables connect and disconnect actions while a global operation is running. */
  busy?: boolean;
  /** SSH terminal list mode: hides type filter, type column, and VPN status column. */
  ssh?: boolean;
  /** Includes `ssh` profiles in the table when true (default false, showing only VPNs). */
  includeSsh?: boolean;
  /** Hides the built-in filter toolbar when a parent container provides filters. */
  workspace?: boolean;
  /** Marks that external filters are active when displaying the empty state. */
  filtered?: boolean;
  /** Controlled favorite profile IDs; when omitted, persists in `Vpn.kvLoad`/`kvSet`. */
  favorites?: readonly string[];
  /** Optional map of profile ID to last-used timestamp (milliseconds). */
  lastUsed?: Readonly<Record<string, number>>;
  /** Global search query matched against name, group, endpoint, subtitle, and type. */
  query?: string;
  /** Called when the user opens a profile row or clicks Edit. */
  onOpen?: (profile: Profile) => void;
  /** Called when the user clicks Add connection from the empty database state. */
  onAdd?: () => void;
  /** Called when the user clicks Connect or Open terminal. */
  onConnect?: (profile: Profile) => void | Promise<void>;
  /** Called when the user clicks Disconnect. */
  onDisconnect?: (profile: Profile) => void | Promise<void>;
  /** Called when the user requests deleting a profile (overrides built-in ConfirmDialog). */
  onDelete?: (profile: Profile) => void | Promise<void>;
  /** Called when the user triggers file transfer for an SSH profile. */
  onTransfer?: (profile: Profile) => void;
  /** Called when the user toggles a profile's favorite state. */
  onFavorite?: (id: string) => void;
  /** Called after copying a profile's config to the clipboard. */
  onCopyConfig?: (profile: Profile) => void;
  /** Additional classes for the root container. */
  class?: string;
  /** Identifier for UI tests. */
  testID?: string;
}

function wgValue(conf: string, key: string): string {
  const re = new RegExp(`^\\s*${key}\\s*=\\s*(.+)$`, "im");
  return conf.match(re)?.[1].trim() ?? "";
}

function ovpnDirective(conf: string, name: string): string[] {
  const line = conf.split("\n").find((l) => l.trim().split(/\s+/)[0] === name);
  return line ? line.trim().split(/\s+/).slice(1) : [];
}

export function kindLabel(kind: Kind): string {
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

export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "disconnected":
      return t("phase.disconnected");
    case "connecting":
      return t("phase.connecting");
    case "connected":
      return t("phase.connected");
    case "reconnecting":
      return t("phase.reconnecting");
    case "disconnecting":
      return t("phase.disconnecting");
    case "error":
      return t("phase.error");
  }
}

export function isFullTunnel(p: Profile): boolean {
  return (
    (p.kind === "fortigate" && p.exit_node) ||
    p.kind === "ssh_exit" ||
    (p.kind === "tailscale" && Boolean(p.exit_node)) ||
    (p.kind === "wireguard" && [...p.config.matchAll(/^\s*AllowedIPs[ \t]*=([^\r\n;#]*)/gim)]
      .some(([, cidrs]) => cidrs.split(",").some((cidr) => ["0.0.0.0/0", "::/0"].includes(cidr.trim())))) ||
    (p.kind === "openvpn" && /^\s*redirect-gateway(?:\s|$)/im.test(p.config))
  );
}

function profileSubtitle(p: Profile): string {
  const allTraffic = t("connections.all_traffic_suffix");
  switch (p.kind) {
    case "fortigate":
      return `${t("connections.login_prefix")} ${p.username}${p.exit_node ? allTraffic : ""}`;
    case "ssh_exit":
      return `${t("connections.user_prefix")} ${p.user}${allTraffic}`;
    case "ssh":
      return `${p.user} · ${p.auth === "key" ? "key" : "password"}`;
    case "tailscale":
      return p.exit_node ? `Exit node ${p.exit_node}` : t("connections.tailnet_access");
    case "netbird":
      return `${t("connections.profile_prefix")} ${p.nb_profile}`;
    case "wireguard":
      return wgValue(p.config, "Address") + (isFullTunnel(p) ? allTraffic : "");
    case "openvpn":
      return (
        (p.username ? `${t("connections.login_prefix")} ${p.username}` : t("connections.certificate")) +
        (isFullTunnel(p) ? allTraffic : "")
      );
  }
}

export function profileEndpoint(p: Profile): string {
  switch (p.kind) {
    case "fortigate":
    case "ssh_exit":
    case "ssh":
      return `${p.host}:${p.port}`;
    case "tailscale":
      return p.login_server.replace(/^https?:\/\//, "") || "controlplane.tailscale.com";
    case "wireguard":
      return wgValue(p.config, "Endpoint");
    case "openvpn": {
      const [host, port] = ovpnDirective(p.config, "remote");
      return host ? `${host}:${port ?? ovpnDirective(p.config, "port")[0] ?? 1194}` : "";
    }
    case "netbird":
      return p.management_url.replace(/^https?:\/\//, "");
  }
}

function profileConfig(p: Profile): string {
  const joinLines = (...lines: (string | false | undefined)[]) =>
    lines.filter(Boolean).join("\n");
  switch (p.kind) {
    case "wireguard":
    case "openvpn":
      return p.config.trim();
    case "ssh":
    case "ssh_exit":
      return joinLines(
        `Host ${p.name.replace(/\s+/g, "-")}`,
        `  HostName ${p.host}`,
        `  User ${p.user}`,
        `  Port ${p.port}`,
        p.auth === "key" && p.key_path && `  IdentityFile ${p.key_path}`,
      );
    case "fortigate":
      return joinLines(
        `host = ${p.host}`,
        `port = ${p.port}`,
        `username = ${p.username}`,
        ...p.trusted_certs.map((c) => `trusted-cert = ${c}`),
        `set-routes = ${+p.set_routes}`,
        `set-dns = ${+p.set_dns}`,
        `pppd-use-peerdns = ${+p.pppd_use_peerdns}`,
      );
    case "tailscale":
      return [
        "tailscale up",
        p.login_server && `--login-server=${p.login_server}`,
        p.hostname && `--hostname=${p.hostname}`,
        p.exit_node && `--exit-node=${p.exit_node}`,
        p.exit_node && p.exit_node_allow_lan && "--exit-node-allow-lan-access",
        `--accept-routes=${p.accept_routes}`,
        `--accept-dns=${p.accept_dns}`,
      ]
        .filter(Boolean)
        .join(" ");
    case "netbird":
      return [
        "netbird up",
        p.management_url && `--management-url ${p.management_url}`,
        p.hostname && `--hostname ${p.hostname}`,
        p.nb_profile && `--profile ${p.nb_profile}`,
      ]
        .filter(Boolean)
        .join(" ");
  }
}

function isRunningPhase(phase: Phase): boolean {
  return phase === "connecting" || phase === "connected" || phase === "reconnecting";
}

function phaseTextClass(phase: Phase): string {
  switch (phase) {
    case "connected":
      return "text-emerald-600 dark:text-emerald-400";
    case "connecting":
    case "reconnecting":
    case "disconnecting":
      return "text-amber-600 dark:text-amber-400";
    case "error":
      return "text-destructive";
    case "disconnected":
      return "text-muted-foreground";
  }
}

function groupOrder(profile: Profile): string {
  return profile.group ? `0${profile.group.toLowerCase()}` : "1";
}

function readKvSafely(): Record<string, string> {
  try {
    const entries = Vpn.kvLoad("vanta-");
    if (entries && typeof entries === "object") {
      return entries as Record<string, string>;
    }
  } catch {
    // Database may not be initialized in isolated test harnesses.
  }
  return {};
}

function writeKvSafely(key: string, value: string | null): void {
  try {
    Vpn.kvSet(key, value);
  } catch {
    // Ignore storage write errors in test or locked contexts.
  }
}

/** Connection list grouped by folder with favorites, live status, connect/disconnect, and row actions. */
export function ConnectionTable(props: ConnectionTableProps): JSX.Element {
  const [local] = split(props, [
    "profiles",
    "store",
    "phaseOf",
    "busy",
    "ssh",
    "includeSsh",
    "workspace",
    "filtered",
    "favorites",
    "lastUsed",
    "query",
    "onOpen",
    "onAdd",
    "onConnect",
    "onDisconnect",
    "onDelete",
    "onTransfer",
    "onFavorite",
    "onCopyConfig",
    "class",
    "testID",
  ]);

  const ownedStore =
    props.profiles === undefined && props.store === undefined ? useVpnStore() : undefined;
  const activeStore = () => local.store ?? ownedStore;

  const kvInitial = readKvSafely();
  let initialFavs: string[] = [];
  let initialFolded: string[] = [];
  try {
    const parsedFavs = JSON.parse(kvInitial[KEY_FAVORITES] ?? "[]");
    if (Array.isArray(parsedFavs)) initialFavs = parsedFavs.filter((x) => typeof x === "string");
  } catch {
    // Keep empty favorites.
  }
  try {
    const parsedFolded = JSON.parse(kvInitial[KEY_FOLDED] ?? "[]");
    if (Array.isArray(parsedFolded)) initialFolded = parsedFolded.filter((x) => typeof x === "string");
  } catch {
    // Keep all groups expanded.
  }

  const ownedFavorites = signal<string[]>(initialFavs);
  const foldedGroups = signal<string[]>(initialFolded);
  const hideEndpoints = signal<boolean>(kvInitial[KEY_HIDE_ENDPOINTS] === "true");

  const kindFilter = signal<"all" | Kind>("all");
  const folderFilter = signal<string>("all");
  const favoritesOnly = signal<boolean>(false);

  const actionBusyId = signal<string | null>(null);
  const feedbackNotice = signal<{ text: string; error: boolean } | null>(null);
  const deleteTarget = signal<Profile | null>(null);
  const deleteBusy = signal(false);

  let tableRef: DataTableRef | undefined;

  const activeFavorites = () =>
    local.favorites !== undefined ? local.favorites : ownedFavorites();

  const toggleFavorite = (id: string) => {
    if (local.onFavorite) {
      local.onFavorite(id);
      return;
    }
    const prev = ownedFavorites();
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    ownedFavorites.set(next);
    writeKvSafely(KEY_FAVORITES, JSON.stringify(next));
  };

  const allProfiles = computed<readonly Profile[]>(() => {
    const raw = local.profiles ?? activeStore()?.profiles() ?? [];
    if (local.ssh || local.includeSsh) return raw;
    return raw.filter((p) => p.kind !== "ssh");
  });

  const statusesMap = (): ReadonlyMap<string, Snapshot> =>
    activeStore()?.statuses() ?? new Map<string, Snapshot>();

  const resolvePhase = (p: Profile): Phase => {
    if (local.phaseOf) return local.phaseOf(p);
    return statusesMap().get(p.id)?.phase ?? "disconnected";
  };

  const groupNames = computed(() =>
    [...new Set(allProfiles().map((p) => p.group).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );

  const hasGroups = computed(() => allProfiles().some((p) => Boolean(p.group)));

  const filteredProfiles = computed(() => {
    const q = (local.query ?? "").trim().toLowerCase();
    const kind = kindFilter();
    const folder = folderFilter();
    const favs = favoritesOnly();
    const favSet = new Set(activeFavorites());

    const list = allProfiles().filter((p) => {
      if (kind !== "all" && p.kind !== kind) return false;
      if (folder !== "all") {
        const expected = p.group ? `g:${p.group}` : "none";
        if (folder !== expected) return false;
      }
      if (favs && !favSet.has(p.id)) return false;
      if (q) {
        const haystack =
          `${p.name} ${p.group} ${profileEndpoint(p)} ${profileSubtitle(p)} ${kindLabel(p.kind)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (!hasGroups()) return list;
    return [...list].sort((a, b) => groupOrder(a).localeCompare(groupOrder(b)));
  });

  const hasLocalFilters = computed(
    () =>
      kindFilter() !== "all" ||
      folderFilter() !== "all" ||
      favoritesOnly(),
  );

  const resetLocalFilters = () => {
    kindFilter.set("all");
    folderFilter.set("all");
    favoritesOnly.set(false);
  };

  const toggleGroup = (group: string) => {
    const current = foldedGroups();
    const next = current.includes(group) ? current.filter((g) => g !== group) : [...current, group];
    foldedGroups.set(next);
    writeKvSafely(KEY_FOLDED, JSON.stringify(next));
  };

  const tableItems = computed<TableRowItem[]>(() => {
    const rows = filteredProfiles();
    if (!hasGroups()) {
      return rows.map((profile) => ({ rowKind: "profile", profile }));
    }

    const counts = new Map<string, number>();
    for (const r of rows) {
      counts.set(r.group, (counts.get(r.group) ?? 0) + 1);
    }

    const foldedSet = new Set(foldedGroups());
    const out: TableRowItem[] = [];
    let lastGroup: string | null = null;

    for (const profile of rows) {
      if (profile.group !== lastGroup) {
        lastGroup = profile.group;
        out.push({
          rowKind: "group",
          group: profile.group,
          count: counts.get(profile.group) ?? 0,
          folded: foldedSet.has(profile.group),
        });
      }
      if (!foldedSet.has(profile.group)) {
        out.push({ rowKind: "profile", profile });
      }
    }
    return out;
  });

  const dateFormatter = computed(
    () =>
      new Intl.DateTimeFormat(locale(), {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
  );

  const tableData = computed<TableRowData[]>(() =>
    tableItems().map((item) => {
      if (item.rowKind === "group") {
        const title = item.group || t("group.none");
        return {
          id: `group:${item.group}`,
          connection: `${title} (${item.count})`,
          type: "",
          endpoint: "",
          status: "",
          lastUsed: "",
          actions: "",
        };
      }
      const p = item.profile;
      const phase = resolvePhase(p);
      return {
        id: p.id,
        connection: p.name,
        type: kindLabel(p.kind),
        endpoint: hideEndpoints() ? MASK : profileEndpoint(p) || "—",
        status: p.kind === "ssh" ? "—" : phaseLabel(phase),
        lastUsed: local.lastUsed?.[p.id] ? dateFormatter().format(local.lastUsed[p.id]) : "—",
        actions: "",
      };
    }),
  );

  const rowClasses = computed<string[]>(() =>
    tableItems().map((item) =>
      item.rowKind === "group" ? "bg-muted/40 hover:bg-muted/40" : "",
    ),
  );

  const columns = computed<DataTableColumn[]>(() => {
    const cols: DataTableColumn[] = [
      {
        key: "connection",
        title: t("connections.col_connection"),
        width: 220,
        minWidth: 160,
        grow: 1,
      },
    ];
    if (!local.ssh) {
      cols.push({
        key: "type",
        title: t("connections.col_type"),
        width: 112,
        minWidth: 92,
      });
    }
    cols.push({
      key: "endpoint",
      title: t("connections.col_endpoint"),
      width: 185,
      minWidth: 120,
      grow: 0.7,
    });
    if (!local.ssh) {
      cols.push({
        key: "status",
        title: t("connections.col_status"),
        width: 145,
        minWidth: 110,
      });
    }
    if (local.workspace) {
      cols.push({
        key: "lastUsed",
        title: t("connections.col_last_used"),
        width: 130,
        minWidth: 100,
      });
    }
    cols.push({
      key: "actions",
      title: t("connections.col_actions"),
      width: local.ssh ? 210 : 255,
      minWidth: 200,
      align: "end",
      selectable: false,
    });
    return cols;
  });

  const actionsColumnIndex = computed(() =>
    columns().findIndex((col) => col.key === "actions"),
  );

  const handleConnect = async (p: Profile) => {
    if (local.onConnect) {
      await local.onConnect(p);
      return;
    }
    actionBusyId.set(p.id);
    feedbackNotice.set(null);
    try {
      if (p.kind === "netbird") {
        await Vpn.nbUp(p.id);
      } else if (p.kind === "tailscale") {
        await Vpn.tsUp(p.id);
      } else {
        const store = activeStore();
        if (store) {
          await store.connect(p.id);
        } else {
          await Vpn.connect(p.id);
        }
      }
    } catch (error) {
      feedbackNotice.set({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    } finally {
      actionBusyId.set(null);
    }
  };

  const handleDisconnect = async (p: Profile) => {
    if (local.onDisconnect) {
      await local.onDisconnect(p);
      return;
    }
    actionBusyId.set(p.id);
    feedbackNotice.set(null);
    try {
      if (p.kind === "netbird") {
        await Vpn.nbDown();
      } else if (p.kind === "tailscale") {
        await Vpn.tsDown();
      } else {
        const store = activeStore();
        if (store) {
          store.disconnect(p.id);
        } else {
          Vpn.disconnect(p.id);
        }
      }
    } catch (error) {
      feedbackNotice.set({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    } finally {
      actionBusyId.set(null);
    }
  };

  const handleCopyConfig = async (p: Profile) => {
    try {
      await Clipboard.writeText(profileConfig(p));
      feedbackNotice.set({
        text: t("connections.config_copied", { name: p.name }),
        error: false,
      });
      local.onCopyConfig?.(p);
    } catch (error) {
      feedbackNotice.set({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    }
  };

  const requestDelete = (p: Profile) => {
    if (local.onDelete) {
      void local.onDelete(p);
      return;
    }
    deleteTarget.set(p);
  };

  const confirmDeleteOrDisconnect = async () => {
    const target = deleteTarget();
    if (!target) return;
    const phase = resolvePhase(target);
    const active = phase !== "disconnected" && phase !== "error";

    deleteBusy.set(true);
    try {
      if (active) {
        await handleDisconnect(target);
        deleteTarget.set(null);
      } else {
        const store = activeStore();
        if (store) {
          store.deleteProfile(target.id);
        } else {
          Vpn.deleteProfile(target.id);
        }
        deleteTarget.set(null);
      }
    } catch (error) {
      feedbackNotice.set({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    } finally {
      deleteBusy.set(false);
    }
  };

  const buildDesktopMenu = (p: Profile): (DesktopMenuItem | null | false)[] => {
    const isVpn = p.kind !== "ssh";
    const phase = resolvePhase(p);
    const running = isRunningPhase(phase);
    const isBusy = Boolean(local.busy) || actionBusyId() === p.id;
    const isFav = activeFavorites().includes(p.id);

    return [
      isVpn && running
        ? {
            label: t("connections.disconnect"),
            disabled: isBusy,
            onSelect: () => {
              void handleDisconnect(p);
            },
          }
        : {
            label: isVpn ? t("connections.connect") : t("connections.open_terminal"),
            disabled: (isBusy && isVpn) || phase === "disconnecting",
            onSelect: () => {
              void handleConnect(p);
            },
          },
      !isVpn &&
        local.onTransfer !== undefined && {
          label: t("connections.transfer_files"),
          onSelect: () => local.onTransfer?.(p),
        },
      local.onOpen !== undefined && {
        label: t("connections.edit"),
        onSelect: () => local.onOpen?.(p),
      },
      {
        label: t("connections.copy_config"),
        onSelect: () => {
          void handleCopyConfig(p);
        },
      },
      !local.ssh && {
        label: isFav
          ? t("connections.remove_favorite")
          : t("connections.add_favorite"),
        onSelect: () => toggleFavorite(p.id),
      },
      { type: "separator" },
      {
        label: t("connections.delete"),
        destructive: true,
        onSelect: () => requestDelete(p),
      },
    ];
  };

  const handleTableContextMenu = (event: DataTableContextMenu) => {
    if (!isDesktopAvailable || event.row == null) return;
    const item = tableItems()[event.row];
    if (!item || item.rowKind !== "profile") return;
    void DesktopMenu.popup(buildDesktopMenu(item.profile), {
      x: event.x,
      y: event.y,
    }).finally(() => {
      tableRef?.clearMenuTarget();
    });
  };

  const handleRowActivate = (rowIndex: number) => {
    const item = tableItems()[rowIndex];
    if (!item) return;
    if (item.rowKind === "group") {
      toggleGroup(item.group);
      return;
    }
    local.onOpen?.(item.profile);
  };

  const handleRowPress = (event: DataTablePress) => {
    const item = tableItems()[event.row];
    if (!item) return;
    if (item.rowKind === "group") {
      toggleGroup(item.group);
      return;
    }
    if (event.column === actionsColumnIndex()) return;
    local.onOpen?.(item.profile);
  };

  const typeSelectItems = computed<SelectItem[]>(() => {
    const items: SelectItem[] = [{ value: "all", title: t("connections.all_types") }];
    const kinds: readonly Kind[] = local.includeSsh ? ["ssh", ...VPN_KINDS] : VPN_KINDS;
    for (const k of kinds) {
      items.push({ value: k, title: kindLabel(k) });
    }
    return items;
  });

  const groupSelectItems = computed<SelectItem[]>(() => {
    const items: SelectItem[] = [{ value: "all", title: t("connections.all_groups") }];
    for (const g of groupNames()) {
      items.push({ value: `g:${g}`, title: g });
    }
    items.push({ value: "none", title: t("group.none") });
    return items;
  });

  const renderHeaderCell = (header: DataTableHeaderCell): JSX.Element => {
    if (header.key === "endpoint") {
      const hidden = hideEndpoints();
      return (
        <View class="flex-row items-center gap-1.5">
          <Text class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {header.title}
          </Text>
          <Button
            size="sm"
            variant="ghost"
            class="h-6 px-1.5"
            accessibilityLabel={
              hidden ? t("connections.show_endpoints") : t("connections.hide_endpoints")
            }
            accessibilityState={{ pressed: hidden }}
            label={hidden ? t("connections.show") : t("connections.hide")}
            onPress={() => {
              hideEndpoints.set(!hidden);
              writeKvSafely(KEY_HIDE_ENDPOINTS, String(!hidden));
            }}
          />
        </View>
      );
    }

    return (
      <Text class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {header.title}
      </Text>
    );
  };

  const renderCell = (cell: DataTableCell): JSX.Element => {
    const item = tableItems()[cell.row];
    if (!item) return <View />;

    if (item.rowKind === "group") {
      if (cell.key !== "connection") return <View />;
      const groupTitle = item.group || t("group.none");
      return (
        <BaseButton
          accessibilityLabel={
            item.folded
              ? t("connections.expand_group", { name: groupTitle, count: item.count })
              : t("connections.collapse_group", { name: groupTitle, count: item.count })
          }
          accessibilityState={{ expanded: !item.folded }}
          onPress={() => toggleGroup(item.group)}
          class="flex-1 flex-row items-center gap-2 py-1 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Text class="w-3 text-xs text-muted-foreground">
            {item.folded ? "▸" : "▾"}
          </Text>
          <Text class="text-xs font-semibold text-foreground">{groupTitle}</Text>
          <Text class="text-xs text-muted-foreground">· {item.count}</Text>
        </BaseButton>
      );
    }

    const p = item.profile;
    const phase = resolvePhase(p);
    const running = isRunningPhase(phase);
    const isVpn = p.kind !== "ssh";
    const isBusy = Boolean(local.busy) || actionBusyId() === p.id;
    const isFav = activeFavorites().includes(p.id);
    const masked = hideEndpoints();

    switch (cell.key) {
      case "connection":
        return (
          <View class="flex-1 flex-row items-center gap-3 py-1">
            <View class="size-9 shrink-0 items-center justify-center rounded-[10px] bg-secondary">
              <KindIcon kind={p.kind} class="size-4" />
            </View>
            <View class="min-w-0 flex-1 gap-0.5">
              <Text class="line-clamp-1 text-sm font-semibold text-card-foreground">
                {p.name}
              </Text>
              <Text class="line-clamp-1 text-xs text-muted-foreground">
                {masked ? MASK : profileSubtitle(p)}
              </Text>
            </View>
          </View>
        );

      case "type":
        return (
          <Badge
            variant="outline"
            class={
              p.kind === "ssh"
                ? "border-violet-500/30 bg-violet-500/10"
                : "border-emerald-500/30 bg-emerald-500/10"
            }
            textClass={
              p.kind === "ssh"
                ? "text-violet-600 dark:text-violet-300"
                : "text-emerald-700 dark:text-emerald-400"
            }
            label={kindLabel(p.kind)}
          />
        );

      case "endpoint":
        return (
          <View class="flex-1 flex-row items-center gap-1.5">
            <Text class="flex-1 line-clamp-1 text-xs text-muted-foreground">
              {masked ? MASK : profileEndpoint(p) || "—"}
            </Text>
          </View>
        );

      case "status":
        if (p.kind === "ssh") {
          return <Text class="text-xs text-muted-foreground">—</Text>;
        }
        return (
          <Text class={["text-xs font-medium", phaseTextClass(phase)].join(" ")}>
            {`● ${phaseLabel(phase)}`}
          </Text>
        );

      case "lastUsed":
        return (
          <Text class="text-xs text-muted-foreground">
            {local.lastUsed?.[p.id] ? dateFormatter().format(local.lastUsed[p.id]) : "—"}
          </Text>
        );

      case "actions":
        return (
          <View class="flex-1 flex-row items-center justify-end gap-1.5">
            <If
              when={isVpn && running}
              else={
                <Button
                  size="sm"
                  variant="outline"
                  busy={actionBusyId() === p.id}
                  disabled={(isBusy && isVpn) || phase === "disconnecting"}
                  accessibilityLabel={
                    isVpn
                      ? `${t("connections.connect")} ${p.name}`
                      : `${t("connections.open_terminal")} ${p.name}`
                  }
                  label={isVpn ? t("connections.connect") : t("connections.open_terminal")}
                  onPress={() => {
                    void handleConnect(p);
                  }}
                />
              }
            >
              <Button
                size="sm"
                variant="outline"
                busy={actionBusyId() === p.id}
                disabled={isBusy}
                accessibilityLabel={`${t("connections.disconnect")} ${p.name}`}
                label={t("connections.disconnect")}
                onPress={() => {
                  void handleDisconnect(p);
                }}
              />
            </If>

            <If when={!isVpn && local.onTransfer !== undefined}>
              <Button
                size="sm"
                variant="ghost"
                class="px-2"
                accessibilityLabel={`${t("connections.transfer_files")} ${p.name}`}
                label={t("connections.transfer_short")}
                onPress={() => local.onTransfer?.(p)}
              />
            </If>

            <If when={local.onOpen !== undefined}>
              <Button
                size="sm"
                variant="ghost"
                class="px-2"
                accessibilityLabel={`${t("connections.edit")} ${p.name}`}
                label={t("connections.edit")}
                onPress={() => local.onOpen?.(p)}
              />
            </If>

            <If when={!local.ssh}>
              <Button
                size="sm"
                variant="ghost"
                class="px-2"
                selected={isFav}
                accessibilityLabel={
                  isFav
                    ? t("connections.remove_favorite_name", { name: p.name })
                    : t("connections.add_favorite_name", { name: p.name })
                }
                accessibilityState={{ pressed: isFav }}
                textClass={
                  isFav
                    ? "text-amber-500 dark:text-amber-400"
                    : "text-muted-foreground"
                }
                label={isFav ? "★" : "☆"}
                onPress={() => toggleFavorite(p.id)}
              />
            </If>

            <Menu
              align="end"
              popupClass="min-w-48 rounded-lg border border-border bg-popover p-1 shadow-md"
              trigger={
                <BaseButton
                  accessibilityLabel={t("connections.more_actions", { name: p.name })}
                  class="h-8 items-center justify-center rounded-(--radius) border border-transparent px-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  <Text class="text-sm font-semibold text-muted-foreground">⋯</Text>
                </BaseButton>
              }
            >
              <If when={local.onOpen !== undefined}>
                <MenuItem
                  class="rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent"
                  onSelect={() => local.onOpen?.(p)}
                >
                  <Text class="text-sm text-popover-foreground">
                    {t("connections.edit")}
                  </Text>
                </MenuItem>
              </If>
              <MenuItem
                class="rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent"
                onSelect={() => {
                  void handleCopyConfig(p);
                }}
              >
                <Text class="text-sm text-popover-foreground">
                  {t("connections.copy_config")}
                </Text>
              </MenuItem>
              <If when={!local.ssh}>
                <MenuItem
                  class="rounded-sm px-2.5 py-1.5 hover:bg-accent focus:bg-accent"
                  onSelect={() => toggleFavorite(p.id)}
                >
                  <Text class="text-sm text-popover-foreground">
                    {isFav
                      ? t("connections.remove_favorite")
                      : t("connections.add_favorite")}
                  </Text>
                </MenuItem>
              </If>
              <MenuSeparator class="my-1 h-px bg-border" />
              <MenuItem
                destructive={true}
                class="rounded-sm px-2.5 py-1.5 hover:bg-destructive/10 focus:bg-destructive/10"
                onSelect={() => requestDelete(p)}
              >
                <Text class="text-sm text-destructive">{t("connections.delete")}</Text>
              </MenuItem>
            </Menu>
          </View>
        );

      default:
        return <Text class="text-xs text-foreground">{cell.text}</Text>;
    }
  };

  const deleteDialogActive = computed(() => {
    const target = deleteTarget();
    if (!target) return false;
    const phase = resolvePhase(target);
    return phase !== "disconnected" && phase !== "error";
  });

  const deleteDialogDescription = computed(() => {
    const target = deleteTarget();
    if (!target) return "";
    if (deleteDialogActive()) {
      return t("connections.disconnect_before_delete_desc", { name: target.name });
    }
    if (target.kind === "tailscale" || target.kind === "netbird") {
      return t("connections.delete_mesh_desc", { kind: kindLabel(target.kind) });
    }
    return t("connections.delete_desc");
  });

  return (
    <View
      testID={local.testID}
      class={["flex-1 gap-3", local.class].filter(Boolean).join(" ")}
    >
      <If when={feedbackNotice()}>
        {(notice) => (
          <View
            role={notice().error ? "alert" : undefined}
            accessibilityLiveRegion={notice().error ? "assertive" : "polite"}
            class={[
              "flex-row items-center justify-between gap-3 rounded-lg border px-3.5 py-2",
              notice().error
                ? "border-destructive/40 bg-destructive/10"
                : "border-border bg-muted",
            ].join(" ")}
          >
            <Text
              class={[
                "flex-1 text-xs",
                notice().error ? "text-destructive" : "text-foreground",
              ].join(" ")}
            >
              {notice().text}
            </Text>
            <Button
              size="sm"
              variant="ghost"
              accessibilityLabel={t("common.dismiss")}
              label="×"
              onPress={() => feedbackNotice.set(null)}
            />
          </View>
        )}
      </If>

      <View class="flex-1 overflow-hidden rounded-[15px] border border-border bg-card">
        <If when={!local.workspace}>
          <View class="flex-row flex-wrap items-center gap-2.5 border-b border-border px-4 py-3">
            <If when={!local.ssh}>
              <Select
                size="sm"
                class="w-40"
                items={typeSelectItems()}
                value={kindFilter()}
                accessibilityLabel={t("connections.filter_type")}
                onChange={(event) => {
                  kindFilter.set((event.value as "all" | Kind) ?? "all");
                }}
              />
            </If>

            <If when={groupNames().length > 0}>
              <Select
                size="sm"
                class="w-44"
                items={groupSelectItems()}
                value={folderFilter()}
                accessibilityLabel={t("connections.filter_group")}
                onChange={(event) => {
                  folderFilter.set(event.value ?? "all");
                }}
              />
            </If>

            <If when={!local.ssh}>
              <Button
                size="sm"
                variant={favoritesOnly() ? "default" : "outline"}
                selected={favoritesOnly()}
                accessibilityLabel={t("connections.filter_favorites")}
                accessibilityState={{ pressed: favoritesOnly() }}
                label={
                  favoritesOnly()
                    ? `★ ${t("connections.favorites")}`
                    : `☆ ${t("connections.favorites")}`
                }
                onPress={() => favoritesOnly.update((v) => !v)}
              />
            </If>

            <View class="ml-auto flex-row items-center gap-2">
              <Text class="text-xs text-muted-foreground">
                {t("connections.count", { count: filteredProfiles().length })}
              </Text>
            </View>
          </View>
        </If>

        <DataTable<TableRowData>
          ref={(ref) => {
            tableRef = ref;
          }}
          accessibilityLabel={
            local.ssh ? t("connections.table_ssh_label") : t("connections.table_label")
          }
          columns={columns()}
          data={tableData()}
          rowClasses={rowClasses()}
          rowHeight={56}
          headerHeight={38}
          rowSelectable={true}
          columnSelectable={false}
          movableColumns={false}
          resizableColumns={true}
          renderHeaderCell={renderHeaderCell}
          renderCell={renderCell}
          onRowPress={handleRowPress}
          onRowActivate={(event) => handleRowActivate(event.row)}
          onContextMenu={handleTableContextMenu}
          classes={{
            root: "flex-1 min-h-[280px] w-full bg-card",
            header: "border-b border-border bg-muted",
            headerCell: "px-3",
            row: "border-b border-border/60",
            rowHover: "bg-accent/50",
            rowSelected: "bg-accent/70",
            rowActive: "bg-accent",
            cell: "px-3",
            empty: "py-10",
          }}
          empty={
            <View class="items-center justify-center gap-3 px-6 py-10">
              <Text class="text-center text-sm text-muted-foreground">
                {allProfiles().length > 0 || (local.workspace && local.filtered) || hasLocalFilters()
                  ? t("connections.empty_filtered")
                  : local.ssh
                    ? t("connections.empty_ssh")
                    : t("connections.empty_all")}
              </Text>
              <If when={hasLocalFilters()}>
                <Button
                  size="sm"
                  variant="outline"
                  label={t("connections.clear_filters")}
                  onPress={resetLocalFilters}
                />
              </If>
              <If when={allProfiles().length === 0 && !hasLocalFilters() && local.onAdd !== undefined}>
                <Button
                  size="sm"
                  variant="default"
                  label={t("connections.add_connection")}
                  onPress={() => local.onAdd?.()}
                />
              </If>
            </View>
          }
        />
      </View>

      <ConfirmDialog
        open={Boolean(deleteTarget())}
        title={
          deleteDialogActive()
            ? t("connections.disconnect_before_delete_title")
            : t("connections.delete_confirm_title", {
                name: deleteTarget()?.name ?? "",
              })
        }
        description={deleteDialogDescription()}
        confirmLabel={
          deleteDialogActive()
            ? t("connections.disconnect")
            : t("connections.delete")
        }
        cancelLabel={t("common.cancel")}
        destructive={!deleteDialogActive()}
        busy={deleteBusy()}
        onCancel={() => deleteTarget.set(null)}
        onConfirm={() => {
          void confirmDeleteOrDisconnect();
        }}
      />
    </View>
  );
}
