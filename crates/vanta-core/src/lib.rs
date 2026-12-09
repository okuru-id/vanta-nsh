//! Inti VPN Vanta tanpa UI: database, profil, sesi, helper root, dan daemon.
//! Dipakai oleh modul nshm (`ext/vanta-native`) dan binary `vanta-nsh-cli`.
#![cfg_attr(not(target_os = "linux"), allow(dead_code, unused_imports))]

#[macro_use]
pub mod i18n;
#[cfg_attr(windows, path = "daemon_windows.rs")]
#[cfg_attr(not(any(target_os = "linux", windows)), path = "daemon_stub.rs")]
pub mod daemon;
pub mod db;
pub mod helper;
pub mod install;
pub mod netbird;
pub mod network;
pub mod openvpn;
pub mod platform;
pub mod profile;
pub mod session;
#[cfg_attr(not(windows), allow(dead_code))]
pub mod singbox;
pub mod ssh;
#[cfg_attr(not(windows), allow(dead_code))]
pub mod supervise;
pub mod tailscale;
#[cfg(windows)]
pub mod win;
pub mod wireguard;

use serde::Serialize;
use std::sync::Arc;

/// Nama binary CLI (helper, daemon). Beda dengan Vanta Tauri (`vanta`) supaya tidak bentrok.
pub const CLI_NAME: &str = "vanta-nsh-cli";

/// Yang disediakan UI untuk inti: event ke UI, tray, dan browser.
pub trait Host: Send + Sync + 'static {
    /// Event untuk UI, mis. `conn-status`, `conn-log`, `auth-url`, `ts-changed`.
    fn emit(&self, event: &str, payload: serde_json::Value);
    fn open_url(&self, url: &str);
    /// Daftar profil atau status kunci berubah (menu tray perlu digambar ulang).
    fn profiles_changed(&self) {}
    /// Status sesi berubah.
    fn sessions_changed(&self, _all: Vec<session::Snapshot>) {}
}

/// Pengganti `tauri::AppHandle`.
#[derive(Clone)]
pub struct AppHandle {
    pub host: Arc<dyn Host>,
    sessions: session::Sessions,
}

impl AppHandle {
    pub fn new(host: Arc<dyn Host>) -> Self {
        Self { host, sessions: session::Sessions::default() }
    }

    pub fn emit<S: Serialize>(&self, event: &str, payload: S) -> Result<(), String> {
        let v = serde_json::to_value(payload).map_err(|e| e.to_string())?;
        self.host.emit(event, v);
        Ok(())
    }

    pub fn sessions(&self) -> &session::Sessions {
        &self.sessions
    }
}

impl session::Sessions {
    pub fn inner(&self) -> &Self {
        self
    }
}

/// Pengganti `tray.rs`: tray sekarang di UI TSX.
pub mod tray {
    use crate::{session::Snapshot, AppHandle};
    pub fn sync_profiles(app: &AppHandle) {
        app.host.profiles_changed();
    }
    pub fn update(app: &AppHandle, all: Vec<Snapshot>) {
        app.host.sessions_changed(all);
    }
}
