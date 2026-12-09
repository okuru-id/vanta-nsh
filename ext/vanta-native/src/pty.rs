//! Terminal lokal: shell di PTY, output ke `<Terminal>` nsh.

use std::cell::RefCell;
use std::collections::HashMap;
use std::io::{Read, Write};

use nsh_core::prelude::*;
use portable_pty::{CommandBuilder, MasterPty, PtySize, native_pty_system};

struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn portable_pty::Child + Send + Sync>,
}

thread_local! {
    static SESSIONS: RefCell<HashMap<u32, Session>> = RefCell::new(HashMap::new());
    static NEXT: RefCell<u32> = const { RefCell::new(1) };
}

fn size(cols: u32, rows: u32) -> PtySize {
    PtySize { rows: rows.max(1) as u16, cols: cols.max(1) as u16, pixel_width: 0, pixel_height: 0 }
}

/// Bagian akhir `buf` yang belum menjadi UTF-8 lengkap tetap di `buf`.
fn take_utf8(buf: &mut Vec<u8>) -> String {
    let valid = match std::str::from_utf8(buf) {
        Ok(_) => buf.len(),
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => buf.len(),
    };
    let text = String::from_utf8_lossy(&buf[..valid]).into_owned();
    buf.drain(..valid);
    text
}

/// PTY lokal.
#[module]
pub struct Pty;

#[module]
impl Pty {
    /// Menjalankan `$SHELL` di PTY baru. Output dikirim ke `listener`. Mengembalikan id sesi.
    pub fn open(cols: u32, rows: u32, #[args(data)] listener: Callback<String>, _cx: &mut ModuleCx) -> Result<u32, String> {
        let pair = native_pty_system().openpty(size(cols, rows)).map_err(|e| e.to_string())?;
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into());
        let mut cmd = CommandBuilder::new(shell);
        cmd.env("TERM", "xterm-256color");
        if let Some(home) = std::env::var_os("HOME") {
            cmd.cwd(home);
        }
        let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
        drop(pair.slave);
        let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

        let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
        std::thread::spawn(move || {
            let mut chunk = [0u8; 8192];
            let mut pending = Vec::new();
            while let Ok(n) = reader.read(&mut chunk) {
                if n == 0 {
                    break;
                }
                pending.extend_from_slice(&chunk[..n]);
                let text = take_utf8(&mut pending);
                if !text.is_empty() && tx.send(text).is_err() {
                    break;
                }
            }
        });
        crate::stream(listener, rx);

        let id = NEXT.with(|n| {
            let mut n = n.borrow_mut();
            *n += 1;
            *n - 1
        });
        SESSIONS.with(|s| s.borrow_mut().insert(id, Session { master: pair.master, writer, child }));
        Ok(id)
    }

    /// Mengirim input pengguna ke sesi.
    pub fn write(id: u32, data: String) -> Result<(), String> {
        SESSIONS.with(|s| match s.borrow_mut().get_mut(&id) {
            Some(session) => session.writer.write_all(data.as_bytes()).map_err(|e| e.to_string()),
            None => Err(format!("no session {id}")),
        })
    }

    /// Mengubah ukuran PTY (dalam sel).
    pub fn resize(id: u32, cols: u32, rows: u32) -> Result<(), String> {
        SESSIONS.with(|s| match s.borrow().get(&id) {
            Some(session) => session.master.resize(size(cols, rows)).map_err(|e| e.to_string()),
            None => Err(format!("no session {id}")),
        })
    }

    /// Menghentikan shell dan menutup sesi.
    pub fn close(id: u32) {
        if let Some(mut session) = SESSIONS.with(|s| s.borrow_mut().remove(&id)) {
            let _ = session.child.kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::take_utf8;

    #[test]
    fn keeps_incomplete_utf8_tail() {
        let mut buf = "a€".as_bytes()[..2].to_vec();
        assert_eq!(take_utf8(&mut buf), "a");
        buf.extend_from_slice(&"€".as_bytes()[1..]);
        assert_eq!(take_utf8(&mut buf), "€");
        assert!(buf.is_empty());
    }
}
