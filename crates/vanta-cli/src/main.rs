//! Binary root Vanta nsh: helper VPN dan daemon. Tanpa GTK dan QuickJS.
//! GUI (nsh) menjalankan binary ini lewat daemon atau `pkexec` (lihat `vanta_core::daemon`).
use vanta_core::{daemon, helper, i18n, openvpn, wireguard};

fn main() {
    i18n::init();
    let args: Vec<String> = std::env::args().collect();
    let code = match args.get(1).map(String::as_str) {
        #[cfg(target_os = "linux")]
        Some("--helper") => helper::run(),
        #[cfg(target_os = "linux")]
        Some("--sshuttle") => helper::run_sshuttle(),
        #[cfg(target_os = "linux")]
        Some("--wireguard") => wireguard::run_helper(),
        #[cfg(target_os = "linux")]
        Some("--openvpn") => openvpn::run_helper(),
        #[cfg(target_os = "linux")]
        Some("--daemon") => daemon::run_daemon(),
        #[cfg(target_os = "linux")]
        Some("--via-daemon") => daemon::run_bridge(args.get(2).map_or("", String::as_str)),
        _ => {
            eprintln!("usage: {} --helper | --sshuttle | --wireguard | --openvpn | --daemon | --via-daemon <mode>", vanta_core::CLI_NAME);
            2
        }
    };
    std::process::exit(code);
}
