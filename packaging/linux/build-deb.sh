#!/bin/bash
set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
APP_ID=id.okuru.vanta.nsh
UI_DIR=/opt/vanta-nsh
WORK_DIR=$(mktemp -d)
trap 'rm -rf -- "$WORK_DIR"' EXIT

echo "[*] Build output akan disimpan di $WORK_DIR"

# Versi dari Cargo.toml vanta-cli
VERSION=$(grep '^version' "$PROJECT_DIR/crates/vanta-cli/Cargo.toml" | head -1 | cut -d'"' -f2)
echo "[*] Versi paket: $VERSION"

# 1. Jalankan nsh package untuk mendapatkan aplikasi
echo "[*] Membangun aplikasi dengan nsh package..."
cd "$PROJECT_DIR"
if ! ~/.nsh/bin/nsh package --target linux; then
    echo "ERROR: nsh package gagal"
    exit 1
fi

APP_DIR="$PROJECT_DIR/.nsh/out/Vanta nsh"
DESKTOP="$APP_DIR/$APP_ID.desktop"
if [ ! -f "$DESKTOP" ]; then
    echo "ERROR: File desktop tidak ditemukan di $DESKTOP" >&2
    exit 1
fi

UI_BINARY=$(sed -n 's/^Exec=//p' "$DESKTOP")
if [ ! -f "$APP_DIR/$UI_BINARY" ] || [ ! -x "$APP_DIR/$UI_BINARY" ]; then
    echo "ERROR: Binary aplikasi tidak ditemukan di $APP_DIR/$UI_BINARY" >&2
    exit 1
fi

echo "[*] Direktori aplikasi ditemukan: $APP_DIR"

# 2. Build vanta-nsh-cli (binary daemon)
echo "[*] Build vanta-nsh-cli dengan cargo..."
cd "$PROJECT_DIR/crates/vanta-cli"
cargo build --release 2>&1 | tail -20

BINARY="$PROJECT_DIR/target/release/vanta-nsh-cli"
# Binary sebenarnya di crates/vanta-cli/target/release karena crate terpisah
if [ -f "$PROJECT_DIR/crates/vanta-cli/target/release/vanta-nsh-cli" ]; then
    BINARY="$PROJECT_DIR/crates/vanta-cli/target/release/vanta-nsh-cli"
fi

if [ ! -f "$BINARY" ]; then
    echo "ERROR: Binary $BINARY tidak ditemukan setelah build"
    exit 1
fi
echo "[*] Binary siap: $BINARY"

# 3. Susun struktur deb
echo "[*] Menyiapkan struktur paket deb..."
DEBROOT="$WORK_DIR/vanta-nsh-$VERSION"
mkdir -p "$DEBROOT/DEBIAN"
mkdir -p "$DEBROOT/etc/systemd/system"
mkdir -p "$DEBROOT/usr/share/polkit-1/actions"
mkdir -p "$DEBROOT/usr/share/applications"
mkdir -p "$DEBROOT/usr/bin"

# Control file
cat > "$DEBROOT/DEBIAN/control" << EOF
Package: vanta-nsh
Version: $VERSION
Architecture: amd64
Maintainer: Vanta Contributors
Description: Vanta NSH VPN Daemon
 Virtual Access & Network Tunnel Administrator (NSH variant)
 Dapat dijalankan bersama Vanta Tauri tanpa konflik.
Homepage: https://okuru.id
EOF

# Salin file systemd dan polkit
cp "$SCRIPT_DIR/vanta-nsh.service" "$DEBROOT/etc/systemd/system/"
cp "$SCRIPT_DIR/$APP_ID.policy" "$DEBROOT/usr/share/polkit-1/actions/"

# Pakai launcher dari nsh. Set path binary dan nama ikon di paket.
sed -e '/^Icon=/d' \
    -e "s|^Exec=.*|Exec=$UI_DIR/$UI_BINARY\nIcon=$APP_ID|" \
    -e 's/^Categories=.*/Categories=Network;/' \
    "$DESKTOP" > "$DEBROOT/usr/share/applications/$APP_ID.desktop"
install -Dm644 "$PROJECT_DIR/assets/icon.png" \
    "$DEBROOT/usr/share/icons/hicolor/512x512/apps/$APP_ID.png"

# Copy scripts
cp "$SCRIPT_DIR/postinst" "$DEBROOT/DEBIAN/"
cp "$SCRIPT_DIR/prerm" "$DEBROOT/DEBIAN/"
chmod 755 "$DEBROOT/DEBIAN/postinst" "$DEBROOT/DEBIAN/prerm"

# Copy binary daemon
cp "$BINARY" "$DEBROOT/usr/bin/vanta-nsh-cli"
chmod 755 "$DEBROOT/usr/bin/vanta-nsh-cli"

# Letakkan bundle nsh di sebelah binary aplikasi.
install -Dm755 "$APP_DIR/$UI_BINARY" "$DEBROOT$UI_DIR/$UI_BINARY"
cp -r "$APP_DIR/nsh" "$DEBROOT$UI_DIR/"

# 4. Build .deb
echo "[*] Build paket .deb..."
PKG_NAME="vanta-nsh_${VERSION}_amd64.deb"
dpkg-deb --root-owner-group --build "$DEBROOT" "$PROJECT_DIR/$PKG_NAME"

if [ ! -f "$PROJECT_DIR/$PKG_NAME" ]; then
    echo "ERROR: Paket $PKG_NAME tidak berhasil dibuat"
    exit 1
fi

echo "[+] Paket berhasil dibuat: $PROJECT_DIR/$PKG_NAME"
echo ""
echo "[*] Isi paket:"
dpkg-deb -c "$PROJECT_DIR/$PKG_NAME"
