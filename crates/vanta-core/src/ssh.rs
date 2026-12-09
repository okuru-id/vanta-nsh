//! Bagian `ssh.rs` yang dipakai inti VPN: membaca private key. Terminal SSH ada di fase 2.
use crate::i18n::tr;
use std::path::PathBuf;

const DEFAULT_KEYS: [&str; 3] = ["~/.ssh/id_ed25519", "~/.ssh/id_ecdsa", "~/.ssh/id_rsa"];

fn expand_home(path: &str) -> PathBuf {
    match (path.strip_prefix("~/"), dirs::home_dir()) {
        (Some(rest), Some(home)) => home.join(rest),
        _ => PathBuf::from(path),
    }
}

/// Isi private key; `path` kosong = key bawaan di ~/.ssh.
///
/// Dibaca di aplikasi (sebagai user), bukan di helper: helper berjalan sebagai root, jadi
/// path dari user bisa disalahgunakan untuk memakai key milik root atau user lain.
pub fn read_key(path: &str) -> Result<String, String> {
    let file = if path.is_empty() {
        DEFAULT_KEYS.iter().map(|k| expand_home(k)).find(|p| p.exists()).ok_or_else(|| {
            tr(
                "Isi password SSH, pilih file key, atau siapkan key di ~/.ssh (id_ed25519, id_ecdsa, atau id_rsa)",
                "Enter an SSH password, choose a key file, or set up a key in ~/.ssh (id_ed25519, id_ecdsa or id_rsa)",
            )
        })?
    } else {
        expand_home(path)
    };
    let name = file.display();
    let key = std::fs::read_to_string(&file).map_err(|e| trf!("Gagal membaca key {name}: {e}", "Failed to read key {name}: {e}"))?;
    if !key.contains("PRIVATE KEY-----") {
        return Err(trf!(
            "{name} bukan private key OpenSSH (jangan pilih file .pub atau .ppk)",
            "{name} is not an OpenSSH private key (do not choose a .pub or .ppk file)"
        ));
    }
    Ok(key)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn read_key_rejects_public_key() {
        let f = std::env::temp_dir().join(format!("vanta-key-{}", std::process::id()));
        std::fs::write(&f, "ssh-ed25519 AAAA budi@x\n").unwrap();
        assert!(read_key(f.to_str().unwrap()).is_err());
        std::fs::write(&f, "-----BEGIN OPENSSH PRIVATE KEY-----\nx\n").unwrap();
        assert!(read_key(f.to_str().unwrap()).is_ok());
        std::fs::remove_file(&f).unwrap();
        assert!(read_key(f.to_str().unwrap()).is_err());
    }
}
