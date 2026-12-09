# Fase 1d: UI VPN untuk Linux

Pengguna dapat membuat profil, menghubungkan VPN, dan memeriksa status dari jendela Vanta atau tray. Fase ini mencakup F-01 sampai F-06, F-09, F-10, dan F-20.

Jalankan TSX di QuickJS dengan kontrol native nsh. Gunakan `<DataTable>` untuk tabel koneksi sesuai hasil spike. Agent, terminal, profil SSH biasa, SCP, workspace, dan Ringkasan F-14 berada di luar lingkup. SSH Exit (`ssh_exit`) masuk lingkup sebagai VPN.

Dasar lingkup dan runtime ada di [PRD bagian 3](PRD-nsh.md#3-inventaris-fitur), [PRD bagian 5](PRD-nsh.md#5-fase-kerja), dan [Spike](SPIKE.md).

## Pemetaan layar dan komponen

Sumber Vue ada di `vpn-manager/ui/src/`. Setiap baris di bawah menetapkan satu file TSX untuk satu komponen Vue. `App.tsx` di akar tetap menjadi entry point untuk `mount()`.

| Layar atau komponen | File Vue | File TSX target |
|---|---|---|
| Navigasi, Pencarian, Koneksi, VPN, Detail, Log, Preferensi, dan UI pembaruan | `App.vue` | `src/App.tsx` |
| Tabel Koneksi dan VPN | `components/ConnectionTable.vue` | `src/ConnectionTable.tsx` |
| Pilih tipe dan pasang program | `components/ConnectionKindPicker.vue` | `src/ConnectionKindPicker.tsx` |
| Pilih atau buat grup | `components/GroupPicker.vue` | `src/GroupPicker.tsx` |
| Form FortiGate | `components/FortiForm.vue` | `src/FortiForm.tsx` |
| Form SSH Exit | `components/SshForm.vue` | `src/SshForm.tsx` |
| Form WireGuard | `components/WireguardForm.vue` | `src/WireguardForm.tsx` |
| Form OpenVPN | `components/OpenvpnForm.vue` | `src/OpenvpnForm.tsx` |
| Form NetBird | `components/NetbirdForm.vue` | `src/NetbirdForm.tsx` |
| Form Tailscale | `components/TailscaleForm.vue` | `src/TailscaleForm.tsx` |
| Bagian Lanjutan pada form | `components/Advanced.vue` | `src/Advanced.tsx` |
| Layar kunci dan konfirmasi reset | `components/LockScreen.vue` | `src/LockScreen.tsx` |
| Pengaturan master password | `components/MasterPasswordSettings.vue` | `src/MasterPasswordSettings.tsx` |
| Baris pengaturan | `components/SettingRow.vue` | `src/SettingRow.tsx` |
| Sakelar berlabel | `components/SwitchField.vue` | `src/SwitchField.tsx` |
| Tab untuk filter dan Preferensi | `components/AnimatedTabsList.vue` | `src/AnimatedTabsList.tsx` |
| Dialog konfirmasi | `components/ConfirmDialog.vue` | `src/ConfirmDialog.tsx` |
| Menu tindakan untuk profil | `components/ContextActions.vue` | `src/ContextActions.tsx` |
| Input rahasia | `components/PasswordInput.vue` | `src/PasswordInput.tsx` |
| Input port | `components/PortField.vue` | `src/PortField.tsx` |
| Ikon tipe koneksi | `components/KindIcon.vue` | `src/KindIcon.tsx` |
| Kontrol jendela Linux | `components/WindowControls.vue` | `src/WindowControls.tsx` |
| Logo layar kunci | `components/AppLogo.vue` | `src/AppLogo.tsx` |

Tray berasal dari `vpn-manager/src-tauri/src/tray.rs`. Integrasikan tray di `src/App.tsx` dengan `Tray.set()`.

Bagian Pintasan menampilkan `Ctrl+K` untuk pencarian. `ShortcutInput.vue` dan `TerminalSettings.vue` berada di luar lingkup. Vue memakai kedua komponen itu untuk mengubah pintasan terminal. Pakai kontrol dasar nsh sebagai pengganti komponen `components/ui/` dari shadcn-vue.

## Urutan prioritas dan dependensi

| Urutan | Hasil | Dependensi |
|---|---|---|
| 1. P0 | Shell native, pemuatan bahasa, dan pemeriksaan kunci saat mulai. | Entry point nsh, `Vpn.masterStatus`, `Vpn.kvLoad`, dan `Vpn.setLocale`. |
| 2. P0 | Daftar VPN, grup, favorit, dan simpan profil manual untuk enam tipe. | Langkah 1, kontrak JSON profil, dan fungsi profil `Vpn`. |
| 3. P0 | Pasang program VPN. Hubungkan dan putuskan VPN. Tampilkan status dan log. | Langkah 2, helper dan daemon Linux, `Vpn.onEvent`, serta CLI untuk tiap tipe. |
| 4. P0 | Lengkapi impor file, pengelolaan master password, dan tray. | Langkah 1–3, pemilih path lokal, `Tray.set()`, dan sesi NetBird serta Tailscale. |
| 5. P1 | Lengkapi pencarian, pengaturan VPN, tampilan, notifikasi, dan autostart. | Langkah 1–4, penyimpanan `kv`, input native, notifikasi nsh, dan paket Linux untuk autostart. |
| 6. P1 | Lengkapi pemeriksaan dan pemasangan pembaruan. | Langkah 3–5, paket Linux, manifest dan tanda tangan nsh, serta penghentian sesi helper. |

P0 dan P1 menetapkan urutan kerja. Semua langkah harus lulus sebelum Fase 1d selesai. Kerjakan integrasi pemilih path dan paket pembaruan sejak awal karena keduanya memerlukan uji Linux.

## Kriteria penerimaan dan fungsi Vpn

Nama metode pada bagian ini memakai bentuk TSX dari modul `vanta-native`. Ekspor Rust ada di [`vpn.rs`](../ext/vanta-native/src/vpn.rs). Profil memakai objek JSON datar dengan `kind` dan kolom khusus tipe. Muat status awal dengan `statuses()`. Perbarui status dari `conn-status` dan `sessions`. Muat ulang daftar profil saat menerima `profiles-changed` jika aplikasi terbuka kuncinya. Tangani hasil gagal dari panggilan sinkron dan asinkron. Saat layar gagal memuat data, tampilkan pesan gagal dan tindakan untuk mencoba lagi.

### Shell dan pencarian (F-20)

**Vpn:** `masterStatus`, `kvLoad`, `kvSet`, `setLocale`. Pencarian memakai daftar yang sudah dimuat dengan `listProfiles`.

- Tekan `Ctrl+K` dari Log atau Preferensi. Fokus pindah ke kolom cari. Ketik satu kata. Halaman Koneksi menampilkan hasil.
- Cari nama, grup, endpoint, atau tipe dengan huruf besar dan kecil. Hasilnya sama. Hapus kata pencarian. Daftar mengikuti filter yang masih aktif.
- Pilih Indonesia atau Inggris. Label layar, tray, dan pesan baru dari inti VPN mengikuti bahasa yang dipilih. Buka ulang aplikasi. Pilihan tetap berlaku.
- Minimalkan jendela dari kontrol native. Pulihkan jendela dari tray. Maksimalkan jendela. Kembalikan jendela ke ukuran sebelumnya.
- Muat database dengan nilai halaman awal `agent` atau `ssh`. Aplikasi membuka Koneksi.

### Koneksi (F-01, F-03)

**Vpn:** `listProfiles`, `deleteProfile`, `kvLoad`, `kvSet`, `statuses`, `onEvent`, `connect`, `disconnect`, `nbStatus`, `nbUp`, `nbDown`, `tsStatus`, `tsAccounts`, `tsUp`, `tsDown`.

- Buka database uji dengan enam tipe VPN dan satu profil `ssh`. Tabel hanya memuat enam tipe VPN. Profil `ssh` tetap ada di database.
- Tambahkan profil ke Favorit. Pilih filter Favorit. Profil tampil. Buka ulang aplikasi. Favorit tetap tersimpan.
- Pilih satu grup. Tabel hanya menampilkan anggota grup tersebut. Pilih Tanpa grup. Tabel hanya menampilkan profil tanpa grup.
- Pilih Edit dari menu baris. Detail membuka profil yang dipilih. Pilih Hubungkan dari baris profil yang memiliki rahasia tersimpan. Aplikasi memakai rahasia tersebut.
- Coba hapus profil yang aktif. Aplikasi meminta pengguna memutuskan koneksi. Untuk profil yang sudah putus, pilih Batal pada dialog hapus. Profil tetap tampil. Ulangi dengan konfirmasi. Profil dan rahasianya hilang.
- Buka database kosong. Tabel menawarkan Tambah koneksi. Terapkan filter dengan hasil kosong. Tabel menampilkan pesan hasil kosong.

### Pilih tipe dan pasang program (F-01, F-04)

**Vpn:** `requiredApps`, `installApp`, `onEvent`. Segarkan status NetBird dan Tailscale jika layar memakainya.

- Buka Tambah koneksi. Pemilih menampilkan enam tipe VPN. Pilih tiap tipe. Form yang sesuai terbuka.
- Gunakan mesin Debian atau Ubuntu dengan satu program yang belum terpasang. Pemilih menampilkan nama program dan tindakan Pasang. Mulai pemasangan. Tindakan Pasang tidak dapat dikirim ulang selama proses berjalan. Output muncul di Log.
- Selesaikan pemasangan dengan izin admin. Status program berubah menjadi Terpasang. Batalkan izin pada percobaan lain. UI menampilkan pesan gagal dan mengaktifkan kembali tindakan Pasang.

### Detail, form, dan impor profil (F-01, F-02, F-03)

**Vpn:** `listProfiles`, `savedSecret`, `saveProfile`, `deleteProfile`, `importConfig`, `kvLoad`, `statuses`, `onEvent`, `connect`, `disconnect`, `nbStatus`, `nbProfiles`, `nbUp`, `nbDown`, `tsStatus`, `tsAccounts`, `tsAddAccount`, `tsUp`, `tsDown`.

- Buat profil dengan nama dan grup baru. Simpan. Nama dan grup tampil di tabel. Buka detail. Edit profil. Simpan. ID profil tetap sama.
- Buka profil dengan rahasia tersimpan. Kolom rahasia tampil tersamar. Kirim nilai form yang tidak valid. Form menunjukkan pesan dari inti VPN dan tetap terbuka.
- Mulai Hubungkan dari form yang berubah. Aplikasi memakai hasil `saveProfile`. Jika simpan gagal, tindakan hubungkan berhenti. Jika ada konflik full tunnel, dialog meminta konfirmasi sebelum tindakan hubungkan.
- Impor satu file FortiGate, satu `.conf` WireGuard, dan satu `.ovpn` OpenVPN yang valid. Form menampilkan nilai dan peringatan dari hasil impor. Profil masuk tabel setelah pengguna memilih Simpan.
- Batalkan pemilihan file. Form tetap sama. Impor file salah tipe. UI menampilkan pesan gagal. Uji impor OpenVPN dengan sertifikat relatif di folder konfigurasi. Sertifikat masuk ke konfigurasi hasil impor.

| Form | Bagian diuji | Kriteria tambahan |
|---|---|---|
| FortiGate | Host, port, username, rahasia, full tunnel, sertifikat tepercaya, route, DNS, `pppd-use-peerdns`, dan sambung ulang. | Simpan profil valid. Buka ulang. Opsi tampil sesuai nilai yang tersimpan. Masukkan port `0`. Form menampilkan pesan gagal. |
| SSH Exit | Host, port, user, pilihan password atau private key, passphrase, dan sambung ulang. | Ganti mode autentikasi. Password dan passphrase tetap terpisah. Pilih file key. Kolom menerima path lokal. Hubungkan profil. Aplikasi menjalankan alur VPN. |
| WireGuard | Private key, alamat, DNS, peer, opsi lanjutan, config mentah, dan sambung ulang. | Ubah endpoint di form. Config mentah mengikuti perubahan. Tempel config dengan `PrivateKey`. Setelah simpan, config tersimpan tidak memuat `PrivateKey`. UI menolak config dengan `PostUp`. |
| OpenVPN | Config mentah, autentikasi opsional, dan sambung ulang. | Tambahkan `auth-user-pass`. Kolom username dan password muncul. Hapus direktif itu. Kedua kolom hilang. UI menampilkan pesan gagal untuk config dengan direktif `script-security`. |
| NetBird | Management URL, profil, hostname, dan setup key. | Muat profil dari `nbProfiles`. Pilih satu profil atau ketik profil baru. Simpan. Buka ulang. Nilai tetap tampil. |
| Tailscale | Akun, exit node, route, DNS, akses LAN, login server, hostname, dan auth key. | Tambahkan akun dari form. Buka URL dari event `auth-url` di browser. Selesaikan login. Akun muncul pada daftar yang diperbarui. Simpan exit node. Buka ulang. Pilihan tetap tampil. |

Form Tailscale menyimpan ID akun pada profil. `tsUp` menerapkan akun saat profil dihubungkan. `Vpn.tsSwitch()` tersedia untuk mengganti akun secara langsung. Alur form Vue ini memakai `tsUp`.

### VPN aktif dan Log (F-03)

**Vpn:** `listProfiles`, `statuses`, `onEvent`, `connect`, `disconnect`, `nbStatus`, `nbUp`, `nbDown`, `tsStatus`, `tsAccounts`, `tsUp`, `tsDown`.

- Buka halaman VPN tanpa sesi aktif. Kartu menampilkan Tidak terhubung. Hubungkan satu profil. Kartu menampilkan fase terkini, nama, tipe, alamat, dan durasi saat terhubung.
- Putuskan jaringan pada satu profil helper dengan sambung ulang aktif. UI menampilkan fase `reconnecting` saat inti melaporkannya. Pulihkan jaringan. UI menampilkan fase `connected` setelah sesi pulih. Putuskan sesi secara manual. UI menampilkan fase akhir dari inti.
- Ulangi 50 siklus hubungkan, putuskan, dan sambung ulang pada lingkungan uji. UI tetap merespons. Setiap perubahan fase tampil satu kali pada alur status.
- Jalankan NetBird dan Tailscale dengan profil atau akun berbeda dari yang disimpan. UI menandai hanya profil NetBird atau akun Tailscale yang aktif. Segarkan status saat halaman aktif dan setelah tindakan penyedia. Jalankan paling banyak satu putaran pemeriksaan pada satu waktu.
- Kirim 501 baris `conn-log` dari dua sumber. Log Umum menampilkan 500 baris terbaru dengan waktu dan sumber. Filter Log membatasi hasil ke profil terpilih. Log pada Detail selalu mengikuti ID profil itu. Pilih Bersihkan. Log tampil kosong.
- Buka dan tutup halaman Log beberapa kali. Satu event tetap menghasilkan satu baris. Panggil fungsi penghenti `onEvent` saat shell dilepas.

### Layar kunci dan Keamanan (F-05, F-10)

**Vpn:** `masterStatus`, `masterUnlock`, `masterLock`, `masterEnable`, `masterChange`, `masterDisable`, `masterReset`, `listProfiles`, `kvLoad`, `onEvent`.

- Mulai dengan salinan database Tauri yang terkunci. Layar kunci tampil sebelum daftar VPN. Kolom master password menerima fokus. Masukkan password salah. Layar tetap terkunci dan menampilkan pesan gagal. Masukkan password benar. Profil dimuat kembali.
- Pilih Kunci sekarang. UI menyelesaikan penulisan pengaturan yang tertunda. UI mengosongkan cache profil, rahasia, dan log. Tray tidak menawarkan profil untuk dihubungkan. Sesi aktif tetap berjalan.
- Pasang master password baru. Tombol konfirmasi hanya aktif jika kedua isian sama dan panjangnya minimal delapan karakter. Ganti password. Buka ulang aplikasi. Password lama ditolak. Password baru diterima.
- Lepas master password dengan password yang benar. Buka ulang aplikasi. Koneksi dapat dibuka tanpa layar kunci.
- Uji reset hanya pada salinan database. Pilih Lupa master password. UI menampilkan dampak reset dan meminta konfirmasi. Pilih Batal. Data tetap ada. Konfirmasi reset. Profil dan rahasia terenkripsi hilang. Bahasa dan tema tetap tersimpan.

### Tray (F-06)

**Vpn:** `listProfiles`, `masterStatus`, `statuses`, `onEvent`, `connect`, `disconnect`, `disconnectAll`, `nbStatus`, `nbUp`, `nbDown`, `tsStatus`, `tsAccounts`, `tsUp`, `tsDown`.

- Tutup jendela dengan tombol tutup. Jendela tersembunyi. Tray dan sesi tetap aktif. Pilih Tampilkan. Jendela kembali dengan fokus. Jalankan aplikasi kedua kali. Jendela pertama kembali dengan fokus.
- Hubungkan VPN dari menu tray. Ikon dan status tray berubah saat status koneksi berubah. Pilih profil aktif dari tray. Sesi profil itu terputus.
- Aktifkan satu sesi helper, satu sesi NetBird, dan satu sesi Tailscale. Pilih Putuskan semua. Ketiganya terputus. Periksa hasil melalui status tiap penyedia.
- Pilih Keluar. Proses UI berakhir. Uji tray pada desktop Linux dengan dukungan StatusNotifierItem. Pada GNOME, aktifkan AppIndicator untuk uji ini.

### Preferensi (F-10, F-20)

**Vpn:** `kvLoad`, `kvSet`, `setLocale`. Pengaturan Keamanan memakai fungsi master password pada bagian sebelumnya. Autostart dan notifikasi memakai API nsh.

- Pilih Koneksi atau VPN sebagai halaman awal. Buka ulang aplikasi. Halaman yang dipilih terbuka. Profil lama dan pengaturan lain tetap dapat dibaca.
- Ubah nilai bawaan sambung ulang. Buat profil baru untuk tiap tipe yang memiliki sakelar sambung ulang. Sakelar mengikuti nilai bawaan. Nilai pada profil yang sudah ada tetap sama.
- Ubah mode Terang, Gelap, atau Sistem. Ubah aksen, latar, font, ukuran teks, sudut jendela, dan garis tepi. Uji setiap perubahan pada jendela GTK. Buka ulang aplikasi. Nilai yang dipilih tetap berlaku.
- Buka bagian Pintasan. `Ctrl+K` tercantum dan berfungsi sesuai kriteria pencarian.
- Aktifkan jalankan saat login pada paket Linux yang terpasang. Masuk kembali ke sesi Linux. Aplikasi berjalan di tray dengan jendela tersembunyi. Matikan opsi. Masuk kembali. Aplikasi tidak dimulai otomatis.
- Aktifkan notifikasi sistem. Kirim notifikasi uji. Hasil tindakan VPN juga memicu notifikasi saat jendela tidak aktif. Matikan notifikasi. Kedua jenis notifikasi berhenti. Pengaturan suara berlaku saat desktop mendukung suara notifikasi.

### Tentang dan pembaruan (F-09)

**Vpn:** `disconnectAll` dan `statuses` untuk menghentikan dan memeriksa sesi helper sebelum pemasangan. Gunakan `nsh/updater` untuk versi, pemeriksaan, unduhan, dan pemasangan.

- Buka paket Linux dengan feed uji bertanda tangan. UI memeriksa pembaruan saat mulai dan setiap satu jam. Pilih Cek pembaruan. UI menampilkan hasil terbaru, versi baru, atau pesan gagal.
- Saat versi baru tersedia, pilih Nanti. Pemberitahuan ditutup. Tindakan Perbarui tetap tersedia. Pilih Perbarui. Dialog menyebut sesi VPN helper yang akan terputus. Pilih Batal. Sesi tetap aktif.
- Konfirmasi pembaruan pada paket yang mendukung pemasangan. UI menampilkan progres unduhan. UI menunggu sesi helper berhenti sebelum memasang. Aplikasi mulai kembali dengan versi baru.
- Uji feed tidak dapat dijangkau dan paket dengan tanda tangan tidak valid. UI menampilkan pesan gagal saat pengguna meminta pembaruan. Versi terpasang tetap dapat digunakan. Jika sesi helper gagal berhenti, batalkan pemasangan dan tampilkan pesan gagal.
- Uji paket dengan `canInstall: false`. UI menawarkan tautan unduhan. Pemasangan otomatis dinilai dengan paket Linux yang mendukung `installAndRestart`.

## Command Tauri tanpa padanan di vpn.rs

| Command Tauri | Layar | Padanan untuk Fase 1d |
|---|---|---|
| `autostart_enabled` | Preferensi > Umum | `Application.launchAtLogin()` dari `nsh/desktop`. |
| `set_autostart` | Preferensi > Umum | `Application.setLaunchAtLogin(enabled)` dari `nsh/desktop`. Uji perilaku mulai tersembunyi pada paket Linux. |
| `notify` | Preferensi > Notifikasi dan hasil tindakan VPN | `Notifications.show()` dari `nsh`. Pakai `silent` jika pengguna mematikan suara. |
| `check_update` | Tentang dan header | `checkForUpdate()` dari `nsh/updater`. Siapkan konfigurasi `updater` dan manifest bertanda tangan. |
| `install_update` | Dialog pembaruan | `downloadUpdate()` dan `installAndRestart()` dari `nsh/updater`. Periksa sesi helper dengan `Vpn.statuses()` sebelum memasang. |

## Celah integrasi API

| Integrasi | Kondisi saat ini | Syarat untuk menutup celah |
|---|---|---|
| Pilih file konfigurasi dan private key | Dialog Tauri memberi path. `Picker.pickFiles()` pada deklarasi tipe lokal memberi nama dan isi file tanpa path lokal. `Vpn.importConfig(path, kind)` dan kolom private key memakai path. | Sediakan pemilih native yang mengembalikan path lokal. Uji referensi relatif OpenVPN dan akses file milik root melalui alur izin yang ada. |
| Putuskan semua dari tray | `Vpn.disconnectAll()` menghentikan sesi helper. Status NetBird dan Tailscale berasal dari CLI penyedia. | Gunakan `nbDown()` dan `tsDown()` jika penyedia aktif. Segarkan ketiga sumber status setelah tindakan. |
| Penghentian sebelum pembaruan | `all_stopped` tersedia di inti. `vpn.rs` mengekspor `statuses()` dan `disconnectAll()`. | Tunggu sampai setiap sesi helper berfase `disconnected` atau `error`. Batasi waktu tunggu. Jika batas habis, tampilkan pesan gagal dan hentikan pemasangan. |
| Autostart tersembunyi dan pemasangan update | API autostart menerima status aktif saja. Deklarasi updater membatasi pemasangan ke paket yang dapat ditulis pengguna. `nsh.json` saat ini belum memuat `updater`. | Buktikan cara paket Linux mulai ke tray saat login. Gunakan feed nsh yang ditandatangani. Uji pemasangan pada paket target dan tangani `canInstall: false`. |

`Vpn.importConfig` sudah mendukung FortiGate di inti. Komentar ekspornya hanya menyebut WireGuard dan OpenVPN. `conn-status`, `conn-log`, `sessions`, `profiles-changed`, `auth-url`, dan `ts-changed` tersedia lewat `Vpn.onEvent`. Gunakan dialog konfirmasi, pembuka URL, dan kontrol jendela dari nsh.

## Verifikasi fase

Jalankan `nsh check` dan `nsh test`. Jalankan `cargo test` dari `ext/vanta-native`. Arahkan `VANTA_CONFIG_DIR` ke direktori uji saat memakai salinan database Tauri. Uji database dengan dan tanpa master password. Gunakan paket Linux pada sesi GTK untuk menguji tray, pemilihan file, autostart, dan pemasangan pembaruan.
