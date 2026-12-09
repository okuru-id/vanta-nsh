import {
  Image,
  platform,
  split,
  Text,
  token,
  type ColorValue,
  type ImageAsset,
  type ImageStyle,
  type JSX,
  type StyleProp,
} from "nsh";
import fortigateIcon from "../assets/kinds/fortigate.svg";
import netbirdIcon from "../assets/kinds/netbird.svg";
import openvpnIcon from "../assets/kinds/openvpn.svg";
import sshIcon from "../assets/kinds/ssh.svg";
import sshExitIcon from "../assets/kinds/ssh_exit.svg";
import tailscaleIcon from "../assets/kinds/tailscale.svg";
import wireguardIcon from "../assets/kinds/wireguard.svg";
import type { Kind } from "./types";

const KIND_ICONS: Record<Kind, ImageAsset> = {
  fortigate: fortigateIcon,
  ssh_exit: sshExitIcon,
  ssh: sshIcon,
  wireguard: wireguardIcon,
  openvpn: openvpnIcon,
  netbird: netbirdIcon,
  tailscale: tailscaleIcon,
};

const TERMINAL_BADGES: Record<Kind, string> = {
  fortigate: "FG",
  ssh_exit: "SE",
  ssh: "SH",
  wireguard: "WG",
  openvpn: "OV",
  netbird: "NB",
  tailscale: "TS",
};

export interface KindIconProps {
  /** Connection kind whose icon is rendered. */
  kind: Kind;
  /** Tailwind classes applied to the icon container or image. */
  class?: string;
  /** Optional inline image styles merged after the default tint color. */
  style?: StyleProp<ImageStyle>;
  /** Tint color for the template SVG icon (defaults to `foreground` theme token). */
  color?: ColorValue;
  /** Accessible label when the icon is not purely decorative. */
  accessibilityLabel?: string;
  /** Hides the icon from assistive technology when paired with visible text (default true). */
  decorative?: boolean;
  /** Identifier for UI tests. */
  testID?: string;
}

/** Renders the icon representing a VPN or SSH connection kind. */
export function KindIcon(props: KindIconProps): JSX.Element {
  const [local] = split(props, [
    "kind",
    "class",
    "style",
    "color",
    "accessibilityLabel",
    "decorative",
    "testID",
  ]);

  const hiddenFromA11y = () =>
    local.decorative !== undefined ? local.decorative : !local.accessibilityLabel;

  if (platform.idiom === "terminal") {
    return (
      <Text
        testID={local.testID}
        accessibilityLabel={local.accessibilityLabel}
        accessibilityElementsHidden={hiddenFromA11y()}
        class={["font-mono text-xs font-semibold text-foreground", local.class]
          .filter(Boolean)
          .join(" ")}
      >
        {TERMINAL_BADGES[local.kind]}
      </Text>
    );
  }

  return (
    <Image
      testID={local.testID}
      src={KIND_ICONS[local.kind]}
      role={hiddenFromA11y() ? undefined : "image"}
      accessible={!hiddenFromA11y()}
      accessibilityLabel={local.accessibilityLabel}
      accessibilityElementsHidden={hiddenFromA11y()}
      class={["size-4 shrink-0", local.class].filter(Boolean).join(" ")}
      style={[{ tintColor: local.color ?? token("foreground") }, local.style]}
    />
  );
}
