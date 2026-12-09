# Spike fase 0: Vanta dengan nsh

- **Tanggal**: 2026-12-08
- **nsh**: 0.8.1 (`98b97b1`), terpasang di `~/.nsh` (prebuilt, checksum sha256 dicek)
- **Mesin**: Ubuntu 26.04.1 LTS, GTK 4.22.4 (runtime), Rust 1.97.1
- **Prototipe**: `App.tsx`, `ext/vanta-native/`, `App.test.tsx` di repo ini

## Ringkasan

| Item | Status |
|---|---|
| `nsh check` (tipe TSX + crate) | Lulus |
| `cargo test` di `ext/vanta-native` | Lulus |
| `nsh test` (headless, 2 test UI) | Lulus |
| `nsh run --target linux` (window GTK 4) | Berjalan sesudah `libgtk-4-dev` terpasang. Build host pertama: 7 menit |
| Pengukuran RAM nsh | Host dev saja (lihat tabel RAM). Paket rilis belum diukur |

**Keputusan sementara: Go (bersyarat).** Semua item `TBD` di PRD 4.3 dan 4.4 punya jawaban dari API nsh. Prototipe
lulus di runner headless. Keputusan akhir menunggu angka RAM dari window GTK asli.

## Jawaban untuk item TBD (PRD 4.3)

| Tauri | nsh | Bukti |
|---|---|---|
| Event `emit`/`listen` (log, terminal, ACP) | Fungsi modul menerima `Callback<T>` dan mengembalikan `Stop` (di TSX: `() => void`). Thread Rust mengirim data ke `tokio::sync::mpsc`. Task core (`spawn`) membaca channel dan memanggil `listener.post(data)`. Lihat `stream()` di `ext/vanta-native/src/lib.rs`. Untuk status bersama (status koneksi), fungsi dapat mengembalikan `Signal<T>` (di TSX: `Accessor<T>` yang reaktif). | Test "streams log lines from a Rust thread" |
| `tauri-plugin-opener` | `openUrl(url)` dari `nsh`. Perlu capability `openUrl` jika app memakai `capabilities`. | `App.tsx` tombol "Open URL" |
| `tauri-plugin-dialog` | `Picker.pickFiles()` dari `nsh` (dialog file native). Dialog konfirmasi: `AlertDialog`/`Dialog` di `nsh/base`. | `App.tsx` tombol "Pick file" |
| `tauri-plugin-notification` | `Notifications.show({ id, title, body })` dan `Notifications.on("press")` dari `nsh`. | `App.tsx` tombol "Notify" |
| `tauri-plugin-autostart` | `Application.launchAtLogin()` / `setLaunchAtLogin()` dari `nsh/desktop`. Di Linux menulis `~/.config/autostart/<app id>.desktop`. Hanya aktif di app hasil `nsh package`, tidak di `nsh run`. | `App.tsx` tombol "Autostart" |
| `tauri-plugin-single-instance` | `"singleInstance": true` di `nsh.json` dan `Application.on("secondInstance")`. Di Linux memakai GApplication di session bus dengan app id. | `nsh.json`, `App.tsx` |
| Tray (`tray.rs`) | `Tray.set({ icon, tooltip, menu, onClick })` dari `nsh/desktop`. Di Linux: StatusNotifierItem. **GNOME perlu extension AppIndicator** (sama seperti Tauri). Ganti ikon on/off dengan `effect`. | `App.tsx` |
| Tutup window = sembunyi ke tray | `"closeOnPress": false` di `nsh.json` dan `win.on("closePress", () => win.hide())`. | `nsh.json`, `App.tsx` |
| `#[tauri::command]` async | `pub async fn` di `#[module]` (Promise di TSX). Kerja berat: `blocking(...)`. Fungsi yang perlu `spawn` task harus menerima `cx: &mut ModuleCx` (lihat "Temuan"). | `lib.rs`, `pty.rs` |
| Updater | `nsh/updater` (tidak berubah dari PRD 4.6) | Docs `app-updates.md` |

## Jawaban untuk PRD 4.4 (komponen yang memerlukan DOM)

| Komponen | Keputusan |
|---|---|
| Terminal (F-07, F-08) | **Native, tanpa WebView.** nsh punya `<Terminal>` di `nsh/base` (emulator `vte`, warna 256/24-bit, alternate screen, scrollback, IME, `onData`, `onResize`, `onTitleChange`). Opsi A (xterm.js) dan opsi B (`alacritty_terminal`) tidak diperlukan. Prototipe menjalankan `$SHELL` di PTY (`portable-pty`) dan prompt tampil di test headless. Uji `vim`/`top`/`htop` perlu window GTK. |
| Editor kode (F-12, F-15) | Native: `<Editor>` di nsh (`elements/editor.md`). Git diff: `<DiffView>`. |
| Markdown agent (F-11) | Native: `RichEditor`/`TextView` nsh, atau parser Markdown + komponen sendiri. Putuskan di fase 3. |
| Browser agent (F-18) | `<WebView>` nsh (`nsh/webview`). |
| Peta dunia (F-14) | `nsh/canvas` (`Canvas`) atau `Plot`. Putuskan di fase 3. |
| Tabel koneksi (F-01) | `<DataTable>` nsh. |

## Item 5: helper, daemon, dan `pkexec`

GUI nsh dijalankan oleh runner nsh, jadi `main()` milik app tidak menerima flag sendiri. **Keputusan**: pisahkan
binary.

```
/usr/bin/vanta          binary Rust biasa (crate baru, misalnya crates/vanta-cli)
  ├─ --daemon, --helper, --sshuttle, --wireguard, --openvpn, --via-daemon
  ├─ askpass SSH (env ASKPASS), --mcp-browser, --mcp-tasks, --mcp-orchestrator, --mcp-resources
  └─ tanpa flag: exec GUI nsh (/usr/lib/vanta/...)
```

Alasan:

- Path polkit (`org.freedesktop.policykit.exec.path = /usr/bin/vanta`), `vanta.service` (`ExecStart=/usr/bin/vanta --daemon`)
  dan semua pemanggilan `current_exe()` di `daemon.rs`, `ssh.rs`, `browser.rs` tetap sama. Tidak ada perubahan perilaku
  (PRD kriteria sukses 5).
- Binary root (helper/daemon) tidak memuat QuickJS dan GTK. Permukaan serangan sebagai root lebih kecil.
- Logika bersama (`db.rs`, `profile.rs`, validasi helper) masuk ke satu crate library yang dipakai oleh `vanta-cli` dan
  `ext/vanta-native`.

Belum diuji: susunan file hasil `nsh package --target linux` (perlu host GTK). `scripts/build-deb.sh` membungkus
hasil itu bersama `vanta-cli`, polkit, dan `vanta.service`.

## Temuan

1. **Fungsi modul yang memanggil `spawn` harus menerima `cx: &mut ModuleCx`.** Fungsi sinkron tanpa `cx` yang dipanggil
   dari event seperti `onResize` gagal dengan `no reactive runtime`. Dengan `cx`, fungsi berjalan sebagai op di engine
   thread, dan TSX menerima `Promise`. Pakai pola ini untuk semua fungsi yang membuka stream.
2. `Callback` memakai `Rc` (tidak `Send`). Jangan kirim callback ke thread lain. Kirim data lewat channel (pola
   `stream()`).
3. Output PTY dapat memotong karakter UTF-8. `take_utf8()` di `pty.rs` menyimpan sisa byte sampai lengkap (ada unit test).
4. `nsh test` berjalan tanpa `libgtk-4-dev`. CI dapat menjalankan test UI tanpa display.
5. Distro minimum: GTK 4.14+ (Ubuntu 24.04+). Ubuntu 22.04 tidak didukung Disetujui user (PRD pertanyaan 1).
6. App id: `id.okuru.vanta.nsh`, nama `Vanta nsh` (disetujui user). Vanta Tauri memakai `id.okuru.vanta`, jadi data dan single instance tidak bentrok. Fase 1 juga harus memisahkan nilai ini dari Vanta Tauri:
   - folder config `vanta` (`profile.rs`),
   - service keyring `vanta` (`profile.rs`),
   - socket daemon dan nama env `VANTA_SOCKET` / `VANTA_NO_DAEMON` (`daemon.rs`),
   - nama paket `.deb` dan nama binary.

## Angka RAM dan ukuran paket

| Ukuran | Vanta Tauri 0.1.31 | Vanta nsh |
|---|---|---|
| RAM, window terbuka | RSS ≈ 481 MB, PSS ≈ 393 MB (`vanta` + WebKitNetworkProcess + WebKitWebProcess). **Bukan idle**: sesi agent sedang aktif. Ukur ulang saat idle. | Host **dev** (`nsh run`, dev server, debug assertions): RSS 241 MB, PSS 217 MB saat aktif; RSS 193 MB, PSS 149 MB saat idle. Plus `bash` di terminal 8,5 MB. Satu proses, tanpa WebKit. **Rilis** (`nsh package`, idle): RSS 182 MB, PSS 103 MB. |
| Ukuran terpasang `.deb` | 22,5 MB (`Installed-Size: 22543`), memakai WebKitGTK dari sistem | `.tar.gz` 18,9 MB. Terpasang 48 MB: binary 47,4 MB belum di-strip, 39,9 MB sesudah `strip`. Binary memuat runtime GTK/QuickJS nsh. |

## Langkah berikut

1. ~~Install header GTK 4~~ (selesai, 2026-12-09).
2. ~~Uji manual window GTK~~ (selesai, 2026-12-09): tray, tutup ke tray, notifikasi, dialog file, terminal (`vim`, `top`, `htop`, resize). User melaporkan uji selesai tanpa kegagalan.
3. ~~Ukur RAM nsh rilis~~ (selesai). Ukur RAM Tauri saat idle masih perlu dilakukan.
4. Jalankan `nsh package --target linux`, catat susunan file, dan buat `scripts/build-deb.sh`.
5. Jika semua lulus: mulai fase 1 (salin `db.rs`, `profile.rs`, helper, daemon ke crate library bersama).
