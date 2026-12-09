# Vanta (nsh)

Rebuild Vanta dengan [nsh](https://nsh.dev). Rencana: [docs/PRD-nsh.md](docs/PRD-nsh.md). Hasil fase 0: [docs/SPIKE.md](docs/SPIKE.md).
Repo referensi (baca saja): `/home/kurob/code/vpn-manager`.

```text
App.tsx                  entry (sekarang: prototipe spike)
App.test.tsx             test UI headless
nsh.json                 id, window, singleInstance, dependencies
ext/vanta-native/        crate nshm: logika Rust
assets/                  ikon tray dan app
```

## Perintah

```sh
sudo apt install libgtk-4-dev          # sekali, untuk host GTK 4
nsh run --target linux                 # jalankan app
nsh check                              # cek tipe TSX dan crate
nsh test                               # test UI headless + cargo test
cd ext/vanta-native && cargo test      # test Rust saja
```
