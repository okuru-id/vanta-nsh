//! Inti VPN (`vanta-core`) untuk UI TSX. Struct dikirim sebagai JSON; tipe TS ada di `src/native.ts`.

use std::sync::{Arc, Mutex, OnceLock};

use nsh_core::prelude::*;
use nsh_core::JsonValue;
use serde::{de::DeserializeOwned, Serialize};
use tokio::sync::mpsc::UnboundedSender;
use vanta_core::{db, i18n, install, netbird, network, profile, session, tailscale, AppHandle, Host};

/// Penerima event UI yang aktif (`Vpn.onEvent`).
static LISTENERS: Mutex<Vec<UnboundedSender<JsonValue>>> = Mutex::new(Vec::new());

struct NshHost;

impl Host for NshHost {
    fn emit(&self, event: &str, payload: JsonValue) {
        let msg = serde_json::json!({ "event": event, "payload": payload });
        LISTENERS.lock().unwrap().retain(|tx| tx.send(msg.clone()).is_ok());
    }
    fn open_url(&self, url: &str) {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
    fn profiles_changed(&self) {
        self.emit("profiles-changed", JsonValue::Null);
    }
    fn sessions_changed(&self, all: Vec<session::Snapshot>) {
        self.emit("sessions", serde_json::to_value(all).unwrap_or_default());
    }
}

fn app() -> &'static AppHandle {
    static APP: OnceLock<AppHandle> = OnceLock::new();
    APP.get_or_init(|| {
        i18n::init();
        AppHandle::new(Arc::new(NshHost))
    })
}

fn json<T: Serialize>(v: T) -> Result<JsonValue, String> {
    serde_json::to_value(v).map_err(|e| e.to_string())
}

fn parse<T: DeserializeOwned>(v: JsonValue) -> Result<T, String> {
    serde_json::from_value(v).map_err(|e| e.to_string())
}

/// Menjalankan `f` di thread blocking (proses, polkit, jaringan).
async fn run<R: Send + 'static>(f: impl FnOnce() -> R + Send + 'static) -> Result<R, String> {
    blocking(f).await.map_err(|e| e.to_string())
}

/// A group of file types that the dialog shows.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct PathFilter {
    /// The label for the file types.
    name: String,
    /// The file extensions without the leading dot.
    extensions: Vec<String>,
}

#[cfg(target_os = "linux")]
async fn check_file_chooser() -> zbus::Result<()> {
    let session = zbus::Connection::session().await?;
    let chooser = zbus::Proxy::new(
        &session,
        "org.freedesktop.portal.Desktop",
        "/org/freedesktop/portal/desktop",
        "org.freedesktop.portal.FileChooser",
    )
    .await?;
    chooser.get_property::<u32>("version").await?;
    Ok(())
}

/// Inti VPN: profil, sesi, master password, install, NetBird, Tailscale.
#[module]
pub struct Vpn;

#[module]
impl Vpn {
    /// Event inti: `{ event, payload }`. Event: `conn-status`, `conn-log`, `sessions`,
    /// `profiles-changed`, `auth-url`, `ts-changed`.
    pub fn on_event(#[args(message)] listener: Callback<JsonValue>, _cx: &mut ModuleCx) -> Stop {
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        LISTENERS.lock().unwrap().push(tx);
        let task = spawn(async move {
            while let Some(m) = rx.recv().await {
                listener.post(m);
            }
        });
        Stop::new(move || drop(task))
    }

    // ------------------------------------------------------------ master password, kv

    /// Status master password: aktif, terkunci.
    pub fn master_status() -> Result<JsonValue, String> {
        json(db::master_status()?)
    }
    /// Buka kunci database dengan master password.
    pub async fn master_unlock(password: String) -> Result<(), String> {
        run(move || db::master_unlock(app().clone(), password)).await?
    }
    /// Kunci database sekarang.
    pub fn master_lock() {
        db::master_lock(app().clone())
    }
    /// Aktifkan master password.
    pub async fn master_enable(password: String) -> Result<(), String> {
        run(move || db::master_enable(password)).await?
    }
    /// Ganti master password.
    pub async fn master_change(old: String, next: String) -> Result<(), String> {
        run(move || db::master_change(old, next)).await?
    }
    /// Matikan master password.
    pub async fn master_disable(password: String) -> Result<(), String> {
        run(move || db::master_disable(password)).await?
    }
    /// Hapus semua data terenkripsi (lupa master password).
    pub fn master_reset() -> Result<(), String> {
        db::master_reset(app().clone())
    }
    /// Pengaturan UI dengan awalan `prefix`.
    pub fn kv_load(prefix: String) -> Result<JsonValue, String> {
        json(db::kv_load(prefix)?)
    }
    /// Simpan satu pengaturan UI; `null` menghapus.
    pub fn kv_set(key: String, value: Option<String>) -> Result<(), String> {
        db::kv_set(key, value)
    }
    /// Bahasa pesan inti: `id` atau `en`.
    pub fn set_locale(lang: String) {
        i18n::set_locale(app().clone(), lang)
    }

    // ------------------------------------------------------------ profil

    /// Semua koneksi tersimpan.
    pub fn list_profiles() -> Result<JsonValue, String> {
        json(profile::list_profiles())
    }
    /// Rahasia tersimpan untuk koneksi `id`.
    pub fn saved_secret(id: String) -> Option<String> {
        profile::saved_secret(id)
    }
    /// Simpan koneksi (baru atau ubah). Mengembalikan profil yang tersimpan.
    pub fn save_profile(profile: JsonValue, secret: Option<String>) -> Result<JsonValue, String> {
        json(profile::save_profile(app().clone(), parse(profile)?, secret)?)
    }
    /// Hapus koneksi dan rahasianya.
    pub fn delete_profile(id: String) -> Result<(), String> {
        profile::delete_profile(app().clone(), id)
    }
    /// Open a dialog to select a file or directory. Return its absolute path,
    /// or null if the user cancels. On Linux, reject if the portal is unavailable.
    pub async fn pick_path(
        title: String,
        filters: Vec<PathFilter>,
        directory: Option<bool>,
    ) -> Result<Option<String>, String> {
        // rfd returns None for both an unavailable portal and a cancellation.
        #[cfg(target_os = "linux")]
        check_file_chooser()
            .await
            .map_err(|error| format!("XDG Desktop Portal file chooser is unavailable: {error}"))?;

        run(move || {
            let mut dialog = rfd::FileDialog::new().set_title(title);
            for filter in filters {
                dialog = dialog.add_filter(filter.name, &filter.extensions);
            }
            let path = if directory.unwrap_or(false) {
                dialog.pick_folder()
            } else {
                dialog.pick_file()
            };
            let Some(path) = path else { return Ok(None) };
            if !path.is_absolute() {
                return Err("The file chooser did not return an absolute path.".into());
            }
            path.into_os_string()
                .into_string()
                .map(Some)
                .map_err(|_| "The file chooser returned a path that is not valid UTF-8.".into())
        })
        .await?
    }

    /// Impor file config WireGuard atau OpenVPN.
    pub async fn import_config(path: String, kind: String) -> Result<JsonValue, String> {
        json(run(move || profile::import_config(path, kind)).await??)
    }

    // ------------------------------------------------------------ sesi

    /// Status semua sesi.
    pub fn statuses() -> Result<JsonValue, String> {
        json(session::statuses(app().sessions()))
    }
    /// Connect koneksi `id`.
    pub async fn connect(id: String, secret: Option<String>, remember: Option<bool>) -> Result<(), String> {
        run(move || session::connect(app().clone(), app().sessions(), id, secret, remember.unwrap_or(false))).await?
    }
    /// Disconnect koneksi `id`.
    pub fn disconnect(id: String) {
        session::disconnect(app().clone(), app().sessions(), id)
    }
    /// Disconnect semua sesi.
    pub fn disconnect_all() {
        session::disconnect_all(app())
    }

    /// Read byte counters and routes for all VPN interfaces.
    pub async fn tunnel_stats() -> Result<JsonValue, String> {
        json(run(network::tunnel_stats).await?)
    }

    /// Resolve a host to its first public IP address. Return `null` if there is no public address.
    pub async fn resolve_host(host: String) -> Result<Option<String>, String> {
        run(move || network::resolve_host(host)).await?
    }

    // ------------------------------------------------------------ install

    /// Program yang diperlukan setiap tipe koneksi dan status pasangnya.
    pub fn required_apps() -> Result<JsonValue, String> {
        json(install::required_apps())
    }
    /// Pasang program untuk tipe koneksi `kind`.
    pub async fn install_app(kind: String) -> Result<bool, String> {
        run(move || install::install_app(app().clone(), kind)).await?
    }

    // ------------------------------------------------------------ NetBird, Tailscale

    /// Status NetBird.
    pub async fn nb_status() -> Result<JsonValue, String> {
        json(run(netbird::nb_status).await?)
    }
    /// Profil NetBird.
    pub async fn nb_profiles() -> Result<Vec<String>, String> {
        run(netbird::nb_profiles).await
    }
    /// Connect NetBird dengan profil koneksi `id`.
    pub async fn nb_up(id: String) -> Result<(), String> {
        run(move || netbird::nb_up(app().clone(), id)).await?
    }
    /// Disconnect NetBird.
    pub async fn nb_down() -> Result<(), String> {
        run(|| netbird::nb_down(app().clone())).await?
    }
    /// Status Tailscale.
    pub async fn ts_status() -> Result<JsonValue, String> {
        json(run(tailscale::ts_status).await?)
    }
    /// Akun Tailscale.
    pub async fn ts_accounts() -> Result<JsonValue, String> {
        json(run(tailscale::ts_accounts).await?)
    }
    /// Connect Tailscale dengan profil koneksi `id`.
    pub async fn ts_up(id: String) -> Result<(), String> {
        run(move || tailscale::ts_up(app().clone(), id)).await?
    }
    /// Ganti akun Tailscale.
    pub async fn ts_switch(id: String) -> Result<(), String> {
        run(move || tailscale::ts_switch(app().clone(), id)).await?
    }
    /// Tambah akun Tailscale (login di browser).
    pub async fn ts_add_account(login_server: String) -> Result<(), String> {
        run(move || tailscale::ts_add_account(app().clone(), login_server)).await?
    }
    /// Disconnect Tailscale.
    pub async fn ts_down() -> Result<(), String> {
        run(|| tailscale::ts_down(app().clone())).await?
    }
}
