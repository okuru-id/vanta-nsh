import { Image, type JSX, type ColorValue, token } from "nsh";
import logo from "../assets/icon.png";

/**
 * Logo V untuk lock screen (sama dengan icon aplikasi).
 */
export function AppLogo(props: { class?: string; color?: ColorValue }): JSX.Element {
  return (
    <Image
      src={logo}
      class={props.class}
      style={{ tintColor: props.color ?? token("primary") }}
    />
  );
}
