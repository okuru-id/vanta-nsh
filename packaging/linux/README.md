# Vanta NSH Linux Packaging

Paket Linux untuk Vanta NSH VPN daemon yang berjalan mandiri dari Vanta Tauri.

## Komponen

- **vanta-nsh.service**: Systemd unit untuk daemon `vanta-nsh-cli --daemon`
- **id.okuru.vanta.nsh.policy**: PolicyKit policy untuk kontrol akses daemon
- **vanta-nsh.desktop**: Desktop entry untuk aplikasi
- **postinst**: Skrip post-install (enable/restart service)
- **prerm**: Skrip pre-remove (disable service)
- **build-deb.sh**: Builder script untuk membuat paket .deb

## Identifikasi Aplikasi

- App ID: `id.okuru.vanta.nsh`
- Binary daemon: `vanta-nsh-cli`
- Socket daemon: `/run/vanta-nsh.sock`
- PolicyKit action: `id.okuru.vanta.nsh.daemon`

## Pembangunan Paket

```bash
./packaging/linux/build-deb.sh
```

Script ini:
1. Menjalankan `~/.nsh/bin/nsh package --target linux` (output di `.nsh/out`)
2. Build binary `vanta-nsh-cli` dengan `cargo build --release` di `crates/vanta-cli`
3. Memasang file di struktur deb sementara
4. Membuat paket `.deb` di direktori kerja

Paket akan berisi:
- Systemd unit di `/etc/systemd/system/`
- PolicyKit policy di `/usr/share/polkit-1/actions/`
- Desktop entry di `/usr/share/applications/`
- Binary daemon di `/usr/bin/`

## Isolasi dari Vanta Tauri

Semua nama, path, dan identifier unik untuk NSH:
- Service: `vanta-nsh.service` (Tauri: `vanta.service`)
- Binary: `vanta-nsh-cli` (Tauri: `vanta`)
- Socket: `/run/vanta-nsh.sock` (Tauri: `/run/vanta-nsh.sock`)
- PolicyKit: `id.okuru.vanta.nsh.daemon` (Tauri: `id.okuru.vanta.daemon`)

Kedua versi dapat diinstal dan berjalan bersama tanpa konflik.
