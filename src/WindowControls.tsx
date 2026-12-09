import { platform, Text, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { currentWindow, type WindowRef } from "nsh/desktop";
import { t } from "./i18n";

export interface WindowControlsProps {
  win?: WindowRef;
  mac?: boolean;
}

function Control(props: {
  label: string;
  glyph: string;
  color: string;
  onPress: () => void;
}): JSX.Element {
  return (
    <Button
      class="size-7 items-center justify-center rounded-full hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      accessibilityLabel={props.label}
      tooltip={<Text class="rounded-md bg-popover px-2 py-1 text-popover-foreground">{props.label}</Text>}
      onPress={props.onPress}
    >
      <View class="size-4 items-center justify-center rounded-full" style={{ backgroundColor: props.color }}>
        <Text class="text-xs font-bold text-[#26221f] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
          {props.glyph}
        </Text>
      </View>
    </Button>
  );
}

export function WindowControls(props: WindowControlsProps = {}): JSX.Element {
  const win = props.win ?? currentWindow();
  const mac = () => props.mac ?? platform.os === "macos";
  const maximized = () => win.state()?.mode === "maximized";
  const close = <Control label={t("window.close_to_tray")} glyph="×" color="#ff5f57" onPress={() => win.hide()} />;

  return (
    <View class="group shrink-0 flex-row items-center gap-0.5 px-[3px]">
      {mac() ? close : null}
      <Control label={t("window.minimize")} glyph="−" color="#febc2e" onPress={() => win.minimize()} />
      <Control
        label={maximized() ? t("window.restore") : t("window.maximize")}
        glyph={maximized() ? "❐" : "□"}
        color="#28c840"
        onPress={() => win.setMode(maximized() ? "normal" : "maximized")}
      />
      {mac() ? null : close}
    </View>
  );
}
