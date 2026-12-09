//! Rust Vanta untuk UI TSX (`import { ... } from "vanta-native"`).
//! `Vpn`: inti VPN (fase 1). `Pty` dan `Spike`: prototipe fase 0 (docs/SPIKE.md).

mod pty;
mod vpn;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use nsh_core::prelude::*;

#[native_module("vanta-native")]
fn native(registry: &mut Registry) {
    registry.module::<Spike>().module::<pty::Pty>().module::<vpn::Vpn>();
}

/// Mengirim aliran baris dari thread Rust ke `listener` di TSX, sampai TSX
/// memanggil fungsi stop. Pola yang sama untuk log VPN, output terminal, dan ACP.
pub(crate) fn stream(listener: Callback<String>, rx: tokio::sync::mpsc::UnboundedReceiver<String>) {
    let mut rx = rx;
    spawn(async move {
        while let Some(line) = rx.recv().await {
            listener.post(line);
        }
    });
}

/// Prototipe fase 0.
#[module]
pub struct Spike;

#[module]
impl Spike {
    /// Versi crate.
    pub fn version() -> String {
        env!("CARGO_PKG_VERSION").to_owned()
    }

    /// Mengirim `count` baris log, satu setiap `interval_ms`, dari thread lain.
    pub fn on_log(count: u32, interval_ms: u32, #[args(line)] listener: Callback<String>, _cx: &mut ModuleCx) -> Stop {
        let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
        let stopped = Arc::new(AtomicBool::new(false));
        let flag = stopped.clone();
        std::thread::spawn(move || {
            for i in 1..=count {
                if flag.load(Ordering::Relaxed) || tx.send(format!("log {i}")).is_err() {
                    break;
                }
                std::thread::sleep(Duration::from_millis(interval_ms.into()));
            }
        });
        stream(listener, rx);
        Stop::new(move || stopped.store(true, Ordering::Relaxed))
    }
}
