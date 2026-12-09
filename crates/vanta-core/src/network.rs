use serde::Serialize;
use std::net::{IpAddr, ToSocketAddrs};

#[cfg(target_os = "linux")]
use std::{fs, path::Path, process::Command};

#[derive(Serialize)]
pub struct TunnelRoute {
    dst: String,
    dev: String,
}

/// Total received and transmitted bytes and routes for all VPN interfaces.
#[derive(Default, Serialize)]
pub struct TunnelStats {
    rx: u64,
    tx: u64,
    routes: Vec<TunnelRoute>,
}

/// Read VPN interface counters and routes. Return zero counters and no routes on other systems.
pub fn tunnel_stats() -> TunnelStats {
    #[cfg(target_os = "linux")]
    {
        let (mut stats, devices) = read_tunnel_counters(Path::new("/sys/class/net"));
        if let Ok(output) = Command::new("ip")
            .args(["-j", "route", "show", "table", "all"])
            .output()
        {
            stats.routes = read_tunnel_routes(&output.stdout, &devices);
        }
        stats
    }
    #[cfg(not(target_os = "linux"))]
    TunnelStats::default()
}

#[cfg(target_os = "linux")]
fn read_tunnel_counters(interfaces: &Path) -> (TunnelStats, Vec<String>) {
    let mut stats = TunnelStats::default();
    let mut devices = Vec::new();
    for entry in fs::read_dir(interfaces).into_iter().flatten().flatten() {
        let path = entry.path();
        // 65534 identifies TUN interfaces. 512 identifies PPP interfaces.
        let interface_type = fs::read_to_string(path.join("type")).unwrap_or_default();
        if !matches!(interface_type.trim(), "65534" | "512") {
            continue;
        }
        let read_bytes = |name| {
            fs::read_to_string(path.join("statistics").join(name))
                .ok()
                .and_then(|value| value.trim().parse::<u64>().ok())
                .unwrap_or(0)
        };
        stats.rx += read_bytes("rx_bytes");
        stats.tx += read_bytes("tx_bytes");
        devices.push(entry.file_name().to_string_lossy().into_owned());
    }
    (stats, devices)
}

#[cfg(target_os = "linux")]
fn read_tunnel_routes(output: &[u8], devices: &[String]) -> Vec<TunnelRoute> {
    let Ok(serde_json::Value::Array(rows)) = serde_json::from_slice(output) else {
        return Vec::new();
    };
    let mut routes: Vec<TunnelRoute> = Vec::new();
    for row in rows {
        let (Some(dst), Some(dev)) = (row["dst"].as_str(), row["dev"].as_str()) else {
            continue;
        };
        let dst = if dst == "default" { "0.0.0.0/0" } else { dst };
        if row["type"].as_str().is_some_and(|kind| kind != "unicast")
            || !devices.iter().any(|device| device == dev)
            || routes
                .iter()
                .any(|route| route.dst == dst && route.dev == dev)
        {
            continue;
        }
        routes.push(TunnelRoute {
            dst: dst.into(),
            dev: dev.into(),
        });
    }
    routes
}

/// Resolve a host to its first public IP address. Return `None` if there is no public address.
pub fn resolve_host(host: String) -> Result<Option<String>, String> {
    let addresses = (host.as_str(), 0)
        .to_socket_addrs()
        .map_err(|error| error.to_string())?;
    Ok(addresses
        .map(|address| address.ip())
        .find(is_public_ip)
        .map(|ip| ip.to_string()))
}

fn is_public_ip(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => {
            let [first, second, ..] = ip.octets();
            !(ip.is_private()
                || ip.is_loopback()
                || ip.is_link_local()
                || ip.is_unspecified()
                || (first == 100 && (64..128).contains(&second)))
        }
        IpAddr::V6(ip) => {
            let first = ip.segments()[0];
            !(ip.is_loopback()
                || ip.is_unspecified()
                || (first & 0xfe00) == 0xfc00
                || (first & 0xffc0) == 0xfe80)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_host_filters_numeric_addresses() {
        for host in [
            "0.0.0.0",
            "10.1.2.3",
            "127.0.0.1",
            "169.254.1.2",
            "172.16.1.2",
            "192.168.1.2",
            "100.64.0.0",
            "100.127.255.255",
            "::",
            "::1",
            "fc00::1",
            "fd00::1",
            "fe80::1",
        ] {
            assert_eq!(resolve_host(host.into()), Ok(None), "{host}");
        }
        for host in [
            "8.8.8.8",
            "100.63.255.255",
            "100.128.0.0",
            "2606:4700::1111",
        ] {
            assert_eq!(resolve_host(host.into()), Ok(Some(host.into())), "{host}");
        }
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn tunnel_counters_sum_only_tun_and_ppp() {
        let root = std::env::temp_dir().join(format!("vanta-tunnels-{}", uuid::Uuid::new_v4()));
        for (name, kind, rx, tx) in [
            ("tun0", "65534\n", "20\n", Some("11\n")),
            ("ppp0", "512\n", "30\n", Some("18\n")),
            ("tun1", "65534\n", "invalid", None),
            ("eth0", "1\n", "500\n", Some("500\n")),
        ] {
            let path = root.join(name);
            fs::create_dir_all(path.join("statistics")).unwrap();
            fs::write(path.join("type"), kind).unwrap();
            fs::write(path.join("statistics/rx_bytes"), rx).unwrap();
            if let Some(tx) = tx {
                fs::write(path.join("statistics/tx_bytes"), tx).unwrap();
            }
        }
        let (stats, mut devices) = read_tunnel_counters(&root);
        fs::remove_dir_all(root).unwrap();

        devices.sort_unstable();
        assert_eq!(devices, ["ppp0", "tun0", "tun1"]);
        assert_eq!(
            serde_json::to_value(stats).unwrap(),
            serde_json::json!({
                "rx": 50, "tx": 29, "routes": []
            })
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn tunnel_routes_keep_unique_unicast_destinations_per_device() {
        let devices = ["tun0".into(), "ppp0".into()];
        let output = br#"[
            {"dst":"default","dev":"tun0"},
            {"dst":"0.0.0.0/0","dev":"tun0","type":"unicast"},
            {"dst":"default","dev":"ppp0"},
            {"dst":"10.0.0.0/8","dev":"tun0","type":"unicast"},
            {"dst":"10.0.0.1","dev":"tun0","type":"local"},
            {"dst":"10.0.0.2","dev":"eth0"},
            {"dst":"10.0.0.3"}
        ]"#;
        let routes = read_tunnel_routes(output, &devices);
        assert_eq!(
            serde_json::to_value(routes).unwrap(),
            serde_json::json!([
                {"dst": "0.0.0.0/0", "dev": "tun0"},
                {"dst": "0.0.0.0/0", "dev": "ppp0"},
                {"dst": "10.0.0.0/8", "dev": "tun0"}
            ])
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn tunnel_routes_are_empty_for_invalid_output() {
        let devices = ["tun0".into()];
        assert!(read_tunnel_routes(b"invalid", &devices).is_empty());
        assert!(read_tunnel_routes(b"{}", &devices).is_empty());
    }
}
