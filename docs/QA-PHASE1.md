# QA Report: Phase 1a to 1c

- **Date**: 2026-12-09
- **Project**: `/home/kurob/code/vanta-nsh`
- **Reference repository**: `/home/kurob/code/vpn-manager` (read-only)
- **Scope**: `crates/vanta-core`, `crates/vanta-cli`, `ext/vanta-native/src/vpn.rs`, and separation from Vanta Tauri

---

## 1. Summary

All automated build and test commands passed with exit code `0`.
The 26 core VPN commands in `ui/src/App.vue` (and its VPN components) exist in `ext/vanta-native/src/vpn.rs`.
Two Overview dashboard commands (`tunnel_stats` and `resolve_host`) and packaging files (`systemd`, `polkit`, `.deb` script) are missing.
Two runtime paths in `crates/vanta-core` (`/run/vanta/ovpn-*` and `/var/lib/vanta/askpass-*`) still use the old Vanta Tauri directory names.

---

## 2. Tests Run and Results

QA ran four test and check commands without code edits, real VPN connections, or `sudo`.

| Scope | Command | Result | Details |
|---|---|---|---|
| `crates/vanta-core` | `cargo test --manifest-path crates/vanta-core/Cargo.toml` | Pass | 26 unit tests: 24 passed, 0 failed, 2 ignored. 0 doc-tests. |
| `crates/vanta-cli` | `cargo test --manifest-path crates/vanta-cli/Cargo.toml` | Pass (0 tests) | Compiled `vanta-core` and `vanta-nsh-cli`. 0 unit tests exist. |
| Root check | `~/.nsh/bin/nsh check` | Pass | Checked and built `vanta-native`. |
| Root test | `~/.nsh/bin/nsh test` | Pass | 3 tests passed, 0 failed (`pty::tests::keeps_incomplete_utf8_tail`, and 2 tests in `App.test.tsx`). |

### Ignored Tests in `crates/vanta-core`

1. `profile::real_data::real_migration`: Marked `#[ignore]` for manual test runs with `XDG_CONFIG_HOME`.
2. `singbox::tests::sing_box_accepts_configs`: Marked `#[ignore]` because it needs the `sing-box` program.

---

## 3. Command Comparison: `src-tauri` vs `ext/vanta-native/src/vpn.rs`

QA compared every VPN-related Tauri command in `ui/src/App.vue` (and its helper libraries and VPN components) with `Vpn` methods in `ext/vanta-native/src/vpn.rs`.

### 3.1 Core VPN Categories (All Present in `vpn.rs`)

| Category | Tauri Command (`src-tauri`) | `vpn.rs` Function | Notes |
|---|---|---|---|
| Connections (`session.rs`) | `statuses` | `Vpn::statuses` | Same return structure (`Vec<session::Snapshot>`). |
| Connections (`session.rs`) | `connect(id, secret, remember)` | `Vpn::connect` | `remember` changed from `bool` to `Option<bool>` (default `false`). |
| Connections (`session.rs`) | `disconnect(id)` | `Vpn::disconnect` | Same behavior. |
| Connections (`session.rs`) | Tray-only `disconnect_all` | `Vpn::disconnect_all` | Added to `vpn.rs` for the TSX tray menu. |
| Profiles (`profile.rs`) | `list_profiles` | `Vpn::list_profiles` | Same behavior. |
| Profiles (`profile.rs`) | `saved_secret(id)` | `Vpn::saved_secret` | Same behavior. |
| Profiles (`profile.rs`) | `save_profile(profile, secret)` | `Vpn::save_profile` | Same behavior. |
| Profiles (`profile.rs`) | `delete_profile(id)` | `Vpn::delete_profile` | Same behavior. |
| Profiles (`profile.rs`) | `import_config(path, kind)` | `Vpn::import_config` | Changed to `async` (runs on blocking thread). |
| Master password (`db.rs`) | `master_status` | `Vpn::master_status` | Same behavior. |
| Master password (`db.rs`) | `master_unlock(password)` | `Vpn::master_unlock` | Same behavior. |
| Master password (`db.rs`) | `master_lock` | `Vpn::master_lock` | Same behavior. |
| Master password (`db.rs`) | `master_enable(password)` | `Vpn::master_enable` | Same behavior. |
| Master password (`db.rs`) | `master_change(old, new)` | `Vpn::master_change(old, next)` | Second parameter renamed from `new` to `next`. |
| Master password (`db.rs`) | `master_disable(password)` | `Vpn::master_disable` | Same behavior. |
| Master password (`db.rs`) | `master_reset` | `Vpn::master_reset` | Same behavior. |
| Settings & Locale (`db.rs`, `i18n.rs`) | `kv_load(prefix)` | `Vpn::kv_load` | Same behavior. |
| Settings & Locale (`db.rs`, `i18n.rs`) | `kv_set(key, value)` | `Vpn::kv_set` | Same behavior. |
| Settings & Locale (`db.rs`, `i18n.rs`) | `set_locale(lang)` | `Vpn::set_locale` | Same behavior. |
| App install (`install.rs`) | `required_apps` | `Vpn::required_apps` | Same behavior. |
| App install (`install.rs`) | `install_app(kind)` | `Vpn::install_app` | Same behavior. |
| NetBird (`netbird.rs`) | `nb_status` | `Vpn::nb_status` | Same behavior. |
| NetBird (`netbird.rs`) | `nb_profiles` | `Vpn::nb_profiles` | Same behavior. |
| NetBird (`netbird.rs`) | `nb_up(id)` | `Vpn::nb_up` | Same behavior. |
| NetBird (`netbird.rs`) | `nb_down` | `Vpn::nb_down` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_status` | `Vpn::ts_status` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_accounts` | `Vpn::ts_accounts` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_up(id)` | `Vpn::ts_up` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_switch(id)` | `Vpn::ts_switch` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_add_account(login_server)` | `Vpn::ts_add_account` | Same behavior. |
| Tailscale (`tailscale.rs`) | `ts_down` | `Vpn::ts_down` | Same behavior. |
| Events | `listen("conn-status" \| "conn-log" \| "auth-url" \| "ts-changed")` | `Vpn::on_event` | Sends `{ event, payload }` for all six events including `sessions` and `profiles-changed`. |

### 3.2 Missing Commands Used by `App.vue` and Its Subviews

`src-tauri` includes these commands for `ui/src/App.vue` (or its Overview and Preferences views), and `ext/vanta-native/src/vpn.rs` does not have them:

1. `tunnel_stats` (`workspace.rs`): `OverviewDashboard.vue` uses this command to read VPN interface traffic and route stats.
2. `resolve_host` (`workspace.rs`): `ui/src/lib/geo.ts` uses this command for the Overview location map.
3. `autostart_enabled` and `set_autostart` (`main.rs`): `nsh/desktop` (`Application.launchAtLogin` and `setLaunchAtLogin`) handles these actions, not `vpn.rs`.
4. `notify` (`task.rs`): `nsh` (`Notifications.show`) handles notifications, not `vpn.rs`.
5. `open_link` (`main.rs`): `nsh` (`openUrl`) and `NshHost::open_url` open URLs, not a `Vpn` method.
6. `check_update` and `install_update` (`update.rs`): The plan assigns updates to `nsh/updater`. No update code exists yet.

---

## 4. Separation from Vanta Tauri and Leftover Old Strings

### 4.1 Confirmed Separation Points

- **Config folder**: `crates/vanta-core/src/profile.rs:204` uses `~/.config/vanta-nsh` (or `VANTA_CONFIG_DIR`). On first start, it copies `~/.config/vanta/vanta.db` without changing the original file.
- **Daemon socket**: `crates/vanta-core/src/daemon.rs:18` sets `SOCKET = "/run/vanta-nsh.sock"` (override: `VANTA_NSH_SOCKET`, disable: `VANTA_NSH_NO_DAEMON`).
- **Polkit action ID**: `crates/vanta-core/src/daemon.rs:19` sets `POLKIT_ACTION = "id.okuru.vanta.nsh.daemon"`. `nsh.json:3` sets `"id": "id.okuru.vanta.nsh"`.
- **CLI binary name**: `crates/vanta-cli/Cargo.toml:2` and `crates/vanta-core/src/lib.rs:32` set `CLI_NAME = "vanta-nsh-cli"`. `crates/vanta-core/src/platform.rs:76-80` looks for `VANTA_NSH_CLI`, sibling `vanta-nsh-cli`, or `/usr/bin/vanta-nsh-cli`.

### 4.2 Leftover Old Strings and Shared Paths Found

| File and Line | Found String or Path | Impact |
|---|---|---|
| `crates/vanta-core/src/openvpn.rs:276` | `/run/vanta/ovpn-{pid}` | High. Shares `/run/vanta` runtime directory with Vanta Tauri instead of `/run/vanta-nsh`. |
| `crates/vanta-core/src/helper.rs:200` | `/var/lib/vanta/askpass-{pid}` | High. Shares `/var/lib/vanta` runtime directory with Vanta Tauri instead of `/var/lib/vanta-nsh`. |
| `.nsh/out/Vanta/id.okuru.vanta.desktop` and `id.okuru.vanta.metainfo.xml` | `id.okuru.vanta` | Medium. Build output uses `id.okuru.vanta` even though `nsh.json` has `id.okuru.vanta.nsh`. |
| `crates/vanta-core/src/daemon.rs:28, 174` | `VANTA_NO_DAEMON=1` (doc comment) and `VANTA_SKIP_POLKIT` (env var) | Low. Comment disagrees with code (`VANTA_NSH_NO_DAEMON`); debug env lacks `_NSH_`. |
| `crates/vanta-core/src/daemon.rs:1, 4, 51, 59, 85, 98` | `vanta --daemon`, `vanta --via-daemon`, `daemon vanta` | Low. Comments and log/error strings still say `vanta` instead of `vanta-nsh-cli`. |
| `crates/vanta-core/src/daemon.rs:22`, `helper.rs:16, 18`, `wireguard.rs:18` | `vanta-daemon: exit `, `vanta-helper: ...` | Info. Internal pipe markers between `vanta-core` and `vanta-nsh-cli`; no disk collision. |
| `crates/vanta-core/src/profile.rs:16, 206` | `KEYRING_SERVICE = "vanta"`, `base.join("vanta")` | Expected. Read-only migration from Vanta Tauri keyring and `vanta.db`. |
| `crates/vanta-core/src/tailscale.rs:329`, `netbird.rs:151`, `ssh.rs:45`, `db.rs:53`, `openvpn.rs:400` | `vanta-ts-{pid}`, `vanta-nb-{pid}`, `vanta-key-{pid}`, `vanta-db-test-{pid}`, `vanta-ovpn-test-{pid}` | Info. Temp paths include process ID, so they do not collide across processes. |

---

## 5. What QA Could Not Confirm

QA could not confirm these items because of scope limits (no code changes, no real VPN connections, and no `sudo`):

1. **Runtime behavior of `ext/vanta-native/src/vpn.rs`**: `vpn.rs` has 0 tests. `App.test.tsx` tests only `Spike` and `Pty`.
2. **CLI dispatch in `crates/vanta-cli`**: `vanta-nsh-cli` has 0 unit tests. QA did not run argument handling (`--helper`, `--sshuttle`, `--wireguard`, `--openvpn`, `--daemon`, `--via-daemon`).
3. **Privilege elevation and daemon IPC**: QA did not run root daemon startup on `/run/vanta-nsh.sock`, `pkcheck` for `id.okuru.vanta.nsh.daemon`, or the `pkexec` fallback.
4. **Live VPN connections and package install**: QA did not run `connect`, `disconnect`, `install_app`, `nb_up`/`nb_down`, or `ts_up`/`ts_down`/`ts_switch`/`ts_add_account`.
5. **Real database and keyring migration**: QA did not test copying a real `~/.config/vanta/vanta.db` to `~/.config/vanta-nsh/vanta.db` or reading secrets from the system keyring.
6. **Ignored core tests**: `real_migration` and `sing_box_accepts_configs` did not run.

---

## 6. List of Gaps

1. **Zero tests for `vpn.rs` and `vanta-cli`**: Neither `ext/vanta-native/src/vpn.rs` nor `crates/vanta-cli` has automated tests for the new nsh integration layer.
2. **Shared root runtime paths**: `openvpn.rs` (`/run/vanta/ovpn-*`) and `helper.rs` (`/var/lib/vanta/askpass-*`) still point to Vanta Tauri folders.
3. **Missing Linux packaging assets**: The repository has no polkit policy file (`id.okuru.vanta.nsh.policy`), no systemd unit (`vanta-nsh.service`), and no `.deb` build script (`scripts/build-deb.sh`).
4. **Missing Overview helper commands**: `tunnel_stats` and `resolve_host` (used by `OverviewDashboard.vue` and `geo.ts`) are not yet exposed in `vpn.rs`.
5. **Missing updater and TSX UI wiring**: `App.tsx` still runs the Phase 0 spike, `src/native.ts` (referenced in `vpn.rs:1`) does not exist yet, and `nsh/updater` is not wired.
6. **Desktop ID mismatch in `.nsh/out/Vanta/`**: Generated `.desktop` and `.metainfo.xml` files still use `id.okuru.vanta` instead of `id.okuru.vanta.nsh`.
7. **Stale doc comments and debug env in `daemon.rs`**: Line 28 documents `VANTA_NO_DAEMON=1` instead of `VANTA_NSH_NO_DAEMON`, and line 174 uses `VANTA_SKIP_POLKIT`.

---

## Fondasi UI

### 1. What Was Tested

QA checked the UI foundation files against `docs/PHASE1-UI.md` and `crates/vanta-core/src`:

- **Types (`src/types.ts`)**: Checked all 20 exported types and interfaces against Rust structs in `crates/vanta-core/src` (`profile.rs`, `session.rs`, `netbird.rs`, `tailscale.rs`, `install.rs`, `db.rs`, `wireguard.rs`, `openvpn.rs`) and JSON events in `ext/vanta-native/src/vpn.rs`.
- **Locales (`src/locales/en.json`, `src/locales/id.json`) and i18n (`src/i18n.ts`)**: Checked key parity (52 keys in each file), locale switching (`setLocale`), `en` fallback, missing-key fallback, and parameter replacement in `src/i18n.test.tsx`.
- **UI components (`src/ui/`)**: Rendered and measured all 10 components (`Badge`, `Button`, `Card`, `ConfirmDialog`, `Dialog`, `Input`, `PasswordInput`, `Select`, `Switch`, `Tabs`) and their subcomponents in `src/ui.test.tsx` with `mount()` and `ViewRef.measure()`. Checked reactive state changes with `signal()`.
- **Test and check commands**: Ran `~/.nsh/bin/nsh test` and `~/.nsh/bin/nsh check` from the repository root without modifying existing source files.

### 2. Results

| Check | Command or Scope | Result | Details |
|---|---|---|---|
| Type parity | `src/types.ts` vs Rust & `vpn.rs` | Pass | 0 mismatched fields across all profile, session, status, account, and event types. |
| Locale key parity & fallback | `src/i18n.test.tsx` | Pass | 4 tests passed, 0 failed. Both JSON files have 52 identical keys. |
| UI component mount & layout | `src/ui.test.tsx` | Pass | 10 tests passed, 0 failed. All 10 components mount, lay out, and react to signal changes. |
| Full test suite | `~/.nsh/bin/nsh test` | Pass | 21 tests passed, 0 failed (1 Rust test, 2 `App.test.tsx`, 4 `src/i18n.test.tsx`, 4 `src/store.test.tsx`, 10 `src/ui.test.tsx`). |
| Workspace type check | `~/.nsh/bin/nsh check` | Fail (out-of-scope files) | 0 errors in UI foundation files; 144 TypeScript errors in 6 unfinished screen files outside scope (`src/Advanced.tsx`, `src/AppLogo.tsx`, `src/LockScreen.tsx`, `src/MasterPasswordSettings.tsx`, `src/SettingRow.tsx`, `src/SwitchField.tsx`). |

### 3. What Could Not Be Verified

1. **Interactive press, toggle, and text-input events (`app.press`, `app.type`)**: `nsh/test` runs interactive UI steps only through `open(entry)` on a standalone app entry file without `nsh/test` imports. `App.tsx` still runs the Phase 0 spike, and QA could not edit `App.tsx` or add extra entry files. Because of this limit, `InputRef.insertText()` did not trigger `onChange` inside bare `mount()`, and QA could not verify real press on `Button`, press toggle on `Switch` and `PasswordInput`, dropdown selection in `Select`, tab click in `TabsTrigger`, or Escape and backdrop clicks on `Dialog` and `ConfirmDialog`.
2. **Locale persistence and UI labels**: `App.tsx` is not wired yet, so QA could not verify `Vpn.kvLoad` and `Vpn.kvSet` persistence across restarts or full UI label translations.

### 4. Bug List

1. **`ConfirmDialog` invokes `onCancel` twice and ignores `closeOn*` flags (`src/ui/ConfirmDialog.tsx:76-81`, `src/ui/Dialog.tsx:50-53`)**: `ConfirmDialog` passes both `onCancel={local.onCancel}` and `onOpenChange` calling `local.onCancel()` when `!event.open`. `BaseDialog` calls both callbacks on an allowed Escape or backdrop close, so `onCancel` runs twice. When `closeOnBackdropPress` or `closeOnEscape` is `false`, `BaseDialog` still calls `onCancel`, so `local.onCancel` still runs. In `Dialog.tsx`, `handleCloseButton` also calls both `onCancel` and `onOpenChange`.
2. **`t()` accesses `Object.prototype` properties and replaces only the first placeholder (`src/i18n.ts:27, 31`)**: `t()` reads `(dict as Record<string, string>)[key]` without an `Object.hasOwn` check, so prototype keys such as `"toString"` do not fall back to `key` and break `text.replace(...)`. Line 31 uses `.replace(...)` instead of `.replaceAll(...)`, so repeated `{param}` placeholders stay unreplaced after the first match.
3. **`Select` with `size="sm"` keeps `text-sm` on the trigger label (`src/ui/Select.tsx:78-84`)**: `TRIGGER_SIZE_CLASSES.sm` sets `text-xs` on the trigger `View`, but the inner `<Text>` hardcodes `text-sm`.
4. **Locale files contain no UI strings (`src/locales/en.json`, `src/locales/id.json`)**: Both files contain 52 core error strings and no UI labels yet.
5. **`getInitialLocale()` hardcodes `"en"` and `setLocale()` does not save to KV (`src/i18n.ts:11-22`)**: Language selection does not persist across app restarts on its own.

---

## Komponen batch 2

### 1. What Was Tested

QA checked all 21 batch 2 files in `src/` against `docs/PHASE1-UI.md` without edits to production source files:

- **Forms and form helpers (`src/FortiForm.tsx`, `src/SshForm.tsx`, `src/WireguardForm.tsx`, `src/OpenvpnForm.tsx`, `src/NetbirdForm.tsx`, `src/TailscaleForm.tsx`, `src/Advanced.tsx`, `src/PortField.tsx`)**: Mounted all six VPN forms and helpers in QuickJS, tested port validation (`validPort`), tested WireGuard private-key extraction and peer editing, tested OpenVPN `auth-user-pass` and blocked directives, and tested `NetbirdForm` and `TailscaleForm` data load and error states with a mock `Vpn` module.
- **Connection list, pickers, actions, and icons (`src/ConnectionTable.tsx`, `src/ConnectionKindPicker.tsx`, `src/GroupPicker.tsx`, `src/ContextActions.tsx`, `src/KindIcon.tsx`)**: Mounted each component in QuickJS, tested `ConnectionTable` store updates on connect/disconnect/events, verified that plain `"ssh"` profiles stay in the store while filtered out of the default VPN table, and tested `ssh`, `workspace`, empty, and error states.
- **Lock screen, master password, and layout utilities (`src/LockScreen.tsx`, `src/MasterPasswordSettings.tsx`, `src/SettingRow.tsx`, `src/SwitchField.tsx`, `src/AppLogo.tsx`, `src/WindowControls.tsx`, `src/AnimatedTabsList.tsx`)**: Mounted each component in QuickJS with a mock `Vpn` module and mock `WindowRef`, and verified `Vpn.masterUnlock`, `Vpn.masterEnable`, `Vpn.masterChange`, `Vpn.masterDisable`, `Vpn.masterLock`, and `Vpn.masterReset` call contracts.
- **System tray (`src/tray.ts`)**: Tested `setupTray()` with mock `Vpn`, `Tray.set`, `Application.on`, and `WindowRef` to verify menu construction, sorted group submenus, `ssh` exclusion, locked-state profile removal, connect/disconnect toggles for helper/NetBird/Tailscale, `disconnectAll`, status transitions (`Disconnected`, `Working…`, `Connected`, `Connection failed`, `Action failed`), window hide/focus events, and cleanup.
- **Translation key audit (`src/` vs `src/locales/en.json` and `src/locales/id.json`)**: Checked all 251 static `t(...)` calls (and 2 conditional calls in `src/SshForm.tsx`) across `src/` against both locale files.

### 2. Test Results

| Check | Command or Scope | Result | Details |
|---|---|---|---|
| New component tests | `src/components.test.tsx` (in `~/.nsh/bin/nsh test`) | Pass | 10 tests passed, 0 failed (using mock `Vpn`, `Tray.set`, `Application.on`, and `WindowRef`). |
| Full test suite | `~/.nsh/bin/nsh test` | Pass | 35 tests passed, 0 failed (1 Rust test, 2 `App.test.tsx`, 10 `src/components.test.tsx`, 4 `src/forms.test.tsx`, 4 `src/i18n.test.tsx`, 4 `src/store.test.tsx`, 10 `src/ui.test.tsx`). |
| Workspace type check | `~/.nsh/bin/nsh check` | Fail (out-of-scope file) | 0 TypeScript errors in all 21 batch 2 files and `src/components.test.tsx`; 1 error in out-of-scope `src/AboutUpdate.tsx:116` (`"off"` vs `"none"` for `accessibilityLiveRegion`). |

### 3. Missing Translation Keys in `src/locales/en.json` and `src/locales/id.json`

`en.json` and `id.json` have 256 identical keys each. Three `t(...)` keys used in `src/MasterPasswordSettings.tsx` are missing from both `src/locales/en.json` and `src/locales/id.json`:

1. `"Minimal karakter"` (`src/MasterPasswordSettings.tsx:41`)
2. `"Password tidak sama."` (`src/MasterPasswordSettings.tsx:42`)
3. `"Minimal karakter. Frasa beberapa kata lebih mudah diingat dan lebih kuat."` (`src/MasterPasswordSettings.tsx:158`)

### 4. Acceptance Criteria Status per Screen

| Screen / Area | Status | Details |
|---|---|---|
| Shell and Search (`WindowControls.tsx`, `i18n.ts`) | Fail / Partial Cannot Be Verified | `WindowControls` and search filtering logic pass in code/mock checks. `i18n.ts` still hardcodes `"en"` and does not persist locale to `kvSet` (Fail). `Ctrl+K`, start page (`agent`/`ssh`), and GTK window behavior cannot be verified because `src/App.tsx` still runs the Phase 0 spike. |
| Connections (`ConnectionTable.tsx`) | Pass (unit/mock) / Cannot Be Verified (interactive) | Default exclusion of `ssh` profiles, store connect/disconnect/event updates, empty states, and workspace/ssh renders pass in `src/components.test.tsx`. Interactive filter clicks, row edit navigation, secret prompts, and delete confirmation presses cannot be verified in bare `mount()`. |
| Kind Picker and Install (`ConnectionKindPicker.tsx`, `KindIcon.tsx`) | Pass (render/state) / Cannot Be Verified (live install) | Renders 6 VPN kinds (`7` with `includeSsh`), disables concurrent installs, and shows load errors. Live Debian/Ubuntu `pkexec` install and Log stream output cannot be verified without a desktop session and `src/App.tsx`. |
| Detail, Forms, and Import (`FortiForm`, `SshForm`, `WireguardForm`, `OpenvpnForm`, `NetbirdForm`, `TailscaleForm`, `Advanced`, `PortField`, `GroupPicker`) | Fail (partial) / Pass (forms & validation) | All 6 forms render, `PortField` validation passes, WireGuard `PrivateKey` stripping and hook blocking pass, OpenVPN `auth-user-pass` and `script-security` blocking pass, and NetBird/Tailscale provider loads pass with mocks. `ProfileForm` in `src/Advanced.tsx:127-131` uses a plain `TextField` instead of `GroupPicker.tsx` (Fail). Local file picker path gap (`Picker.pickFiles`), full-tunnel connect-after-save dialog, live Tailscale browser OAuth, and relative OpenVPN cert import cannot be verified. |
| Lock Screen and Security (`LockScreen.tsx`, `MasterPasswordSettings.tsx`, `AppLogo.tsx`) | Fail | Components mount in QuickJS, but `LockScreen` and `MasterPasswordSettings` fail runtime interaction because of wrong `onChange` event handling, dropped `<Button>` child text, missing locale keys, and missing `autoFocus` (see Bugs 1 to 6). Cache clearing for logs/secrets on `Lock now` cannot be verified without `src/App.tsx`. |
| Tray (`tray.ts`) | Pass (mocked) / Cannot Be Verified (GTK desktop) | `setupTray` passes all mocked menu, group submenu, lock-state, helper/NetBird/Tailscale toggle, `disconnectAll`, status, and window hide/focus tests in `src/components.test.tsx`. Real Linux StatusNotifierItem / AppIndicator display and second-instance launch cannot be verified in headless mode. |

### 5. What Could Not Be Verified

1. **Interactive UI actions (`app.press`, `app.type`, `app.chooseMenuItem`)**: `src/App.tsx` still runs the Phase 0 spike, and QA could not modify files outside `src/components.test.tsx` and `docs/QA-PHASE1.md`. Because of this limit, interactive button clicks, `Select` dropdown picks, `GroupPicker` typing, and `ConfirmDialog` actions could not run through `open()`.
2. **Real Linux desktop and native VPN operations**: GTK `WindowControls` behavior, GNOME/KDE tray icon display, second-instance focus, `Picker.pickFiles` local file paths, `pkexec` package installation, live FortiGate/SSH/WireGuard/OpenVPN/NetBird/Tailscale connections, and browser Tailscale login could not be verified.
3. **Full screen navigation and cache cleanup**: `Ctrl+K` global shortcut, detail screen connect-after-save + full-tunnel confirmation, and clearing log/secret caches on lock require `src/App.tsx` wiring.

### 6. Bug List

1. **`LockScreen` and `MasterPasswordSettings` read `e.target?.value` instead of `e.value` (`src/LockScreen.tsx:68`, `src/MasterPasswordSettings.tsx:142, 155, 166`)**: `PasswordInput` emits `{ value: string }`, not a DOM event. `e.target?.value || ""` always evaluates to `""`, so typing never updates the password signals and Unlock / Submit buttons remain disabled.
2. **`LockScreen` and `MasterPasswordSettings` pass dynamic/multi-part children to `<Button>` (`src/LockScreen.tsx:73-86, 100-115`, `src/MasterPasswordSettings.tsx:110-123, 180-189`)**: `Button.tsx` wraps only `string | number` children in `<Text>`. Expressions such as `{t("Buka")}` and `🔒 {t("Kunci sekarang")}` are functions or arrays, so `nsh` logs `warn a string in a <View> is not shown` and drops the button labels.
3. **Three translation keys in `MasterPasswordSettings` are missing from both locale files (`src/MasterPasswordSettings.tsx:41, 42, 158`)**: `"Minimal karakter"`, `"Password tidak sama."`, and `"Minimal karakter. Frasa beberapa kata lebih mudah diingat dan lebih kuat."` do not exist in `src/locales/en.json` or `src/locales/id.json`.
4. **`MasterPasswordSettings` renders a second full-screen overlay inside `<Dialog>` (`src/MasterPasswordSettings.tsx:128-194`)**: `src/ui/Dialog.tsx` already provides the modal backdrop and card container; nesting `<View class="fixed inset-0 bg-black/50 ...">` duplicates the backdrop and breaks dialog sizing.
5. **`LockScreen` misses `autoFocus` on the password field and uses web-only `fixed`/`grid` classes (`src/LockScreen.tsx:50, 55-56, 66, 89-90`)**: The password input does not set `autoFocus` as required by `docs/PHASE1-UI.md`. Using `fixed inset-0` collapses an unstyled wrapper height to `0` (`LockScreen` requires explicit dimensions on its container or non-fixed layout). `LockScreen.tsx:29, 42` and `MasterPasswordSettings.tsx:78, 92` also use `String(e)` instead of extracting `e.message`.
6. **`ProfileForm` does not use `GroupPicker` (`src/Advanced.tsx:127-131`)**: The profile form still renders a plain `<TextField>` for `group` instead of `src/GroupPicker.tsx`.
7. **Locale selection does not persist across restarts (`src/i18n.ts:11-22`)**: Still present from Phase 1 foundation (`getInitialLocale()` returns `"en"` and `setLocale()` does not write to `Vpn.kvSet`).
8. **Out-of-scope type error in `src/AboutUpdate.tsx:116`**: `accessibilityLiveRegion` uses `"off"` instead of `"none"`, causing `~/.nsh/bin/nsh check` to fail with 1 error.
