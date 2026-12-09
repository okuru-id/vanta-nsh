import { setColorScheme, setTheme, Text, type JSX } from "nsh";
import { AnimatedTabsList } from "./AnimatedTabsList";
import { AboutUpdate } from "./AboutUpdate";
import { getLocale, setLocale, t } from "./i18n";
import { MasterPasswordSettings } from "./MasterPasswordSettings";
import { SettingRow } from "./SettingRow";
import { SwitchField } from "./SwitchField";
import { Button, Select, Tabs, TabsContent, TabsTrigger } from "./ui";
import type { KvEntries } from "./types";

export function readPreference(entries: KvEntries, key: string): string {
  const value = entries[`vanta-${key}`] ?? "";
  return value.startsWith('"') ? value.slice(1, -1) : value;
}

const accents: Record<string, string> = {
  blue: "#2866e8", green: "#087a4c", violet: "#7040c9", orange: "#ad4510", rose: "#bb275b",
};
const backgrounds: Record<string, readonly [string, string]> = {
  navy: ["#e4e9f3", "#161d34"], zinc: ["#eeeef0", "#202027"], slate: ["#e1eaf2", "#172342"],
  dim: ["#dbdee3", "#2e3744"], black: ["#ffffff", "#080808"], stone: ["#eaeae8", "#26201d"],
  mocha: ["#f1e9df", "#30231a"], forest: ["#e2efe6", "#123327"], ocean: ["#deedf3", "#0c2c3c"],
  plum: ["#eae3f3", "#221836"],
};
const fonts: Record<string, string> = { system: "system-ui", serif: "serif", mono: "monospace" };
const sizes: Record<string, number> = { sm: 14, md: 16, lg: 17, xl: 18 };
const radii: Record<string, string> = { none: "0px", sm: "6px", md: "10px", lg: "16px" };

export function preferenceTextSize(entries: KvEntries): number {
  const size = readPreference(entries, "font-size");
  return Object.hasOwn(sizes, size) ? sizes[size] : sizes.md;
}

export function applyAppearance(entries: KvEntries): void {
  const read = (key: string) => readPreference(entries, key);
  const scheme = read("theme");
  setColorScheme(scheme === "light" || scheme === "dark" ? scheme : "system");
  const accent = read("accent");
  const background = read("background");
  const font = read("font");
  const radius = read("window-radius");
  const theme: Record<string, string> = {};
  if (Object.hasOwn(accents, accent)) {
    theme.primary = accents[accent];
    theme["primary-foreground"] = "#ffffff";
    theme.ring = accents[accent];
  }
  if (Object.hasOwn(fonts, font)) theme["font-sans"] = fonts[font];
  if (Object.hasOwn(radii, radius)) theme.radius = radii[radius];
  const colors = Object.hasOwn(backgrounds, background) ? backgrounds[background] : null;
  setTheme({ cssVars: { theme, light: colors ? { background: colors[0] } : {}, dark: colors ? { background: colors[1] } : {} } });
}

interface PreferencesProps {
  entries: KvEntries;
  tab: string;
  onTabChange: (value: string) => void;
  launchAtLogin: boolean | null;
  changingAutostart: boolean;
  onPreference: (key: string, value: string) => void;
  onAutostart: (enabled: boolean) => void;
  onNotify: () => void;
  onError: (error: unknown) => void;
}

export function Preferences(props: PreferencesProps): JSX.Element {
  const tabs = ["general", "vpn", "appearance", "security", "notifications", "shortcuts", "about"];
  const read = (key: string) => readPreference(props.entries, key);
  const notifications = () => read("task-notifications") !== "false";

  function choices(key: string, values: string[], fallback: string, label: (value: string) => string) {
    const selected = () => values.includes(read(key)) ? read(key) : fallback;
    return (
      <SettingRow label={t(`prefs.${key}`)}>
        <Select class="w-48" accessibilityLabel={t(`prefs.${key}`)}
          value={selected()} items={values.map((value) => ({ value, title: label(value) }))}
          onChange={({ value }) => { if (value !== null) props.onPreference(key, value); }} />
      </SettingRow>
    );
  }

  return (
    <Tabs value={props.tab} onValueChange={props.onTabChange} class="gap-5">
      <AnimatedTabsList class="flex-wrap">
        <Each of={tabs}>{(tab) => (
          <TabsTrigger value={tab()} label={t(`prefs.${tab()}`)} testID={`prefs-${tab()}`} />
        )}</Each>
      </AnimatedTabsList>

      <TabsContent value="general" class="gap-4">
        <SettingRow label={t("prefs.language")}>
          <Select class="w-48" accessibilityLabel={t("prefs.language")} value={getLocale()}
            items={[{ value: "en", title: "English" }, { value: "id", title: "Bahasa Indonesia" }]}
            onChange={({ value }) => {
              if (value !== "en" && value !== "id") return;
              try { setLocale(value); } catch (error) { props.onError(error); }
            }} />
        </SettingRow>
        {choices("start-page", ["connections", "vpn"], "connections", (value) => t(`shell.${value}`))}
        <SwitchField label={t("prefs.autostart")} checked={props.launchAtLogin === true}
          disabled={props.launchAtLogin === null || props.changingAutostart}
          onChange={props.onAutostart} />
      </TabsContent>

      <TabsContent value="vpn">
        <SwitchField label={t("prefs.reconnect")} description={t("prefs.reconnect_help")}
          checked={read("vpn-default-reconnect") !== "false"}
          onChange={(value) => props.onPreference("vpn-default-reconnect", String(value))} />
      </TabsContent>

      <TabsContent value="appearance" class="gap-4">
        {choices("theme", ["system", "light", "dark"], "system", (value) => t(`appearance.${value}`))}
        {choices("accent", ["default", ...Object.keys(accents)], "default", (value) => t(`appearance.${value}`))}
        {choices("background", ["default", ...Object.keys(backgrounds)], "default", (value) => t(`appearance.${value}`))}
        {choices("font", Object.keys(fonts), "system", (value) => t(`appearance.${value}`))}
        {choices("font-size", Object.keys(sizes), "md", (value) => t(`appearance.${value}`))}
        {choices("window-radius", Object.keys(radii), "md", (value) => t(`appearance.${value}`))}
        <SwitchField label={t("prefs.window-border")} checked={read("window-border") !== "false"}
          onChange={(value) => props.onPreference("window-border", String(value))} />
      </TabsContent>

      <TabsContent value="security"><MasterPasswordSettings /></TabsContent>

      <TabsContent value="notifications" class="gap-4">
        <SwitchField label={t("prefs.system_notifications")} description={t("prefs.system_notifications_help")}
          checked={notifications()} onChange={(value) => props.onPreference("task-notifications", String(value))} />
        <SwitchField label={t("prefs.notification_sound")} checked={read("task-notification-sound") !== "false"}
          disabled={!notifications()} onChange={(value) => props.onPreference("task-notification-sound", String(value))} />
        <Button class="self-start" variant="outline" label={t("prefs.test_notification")}
          disabled={!notifications()} onPress={props.onNotify} />
      </TabsContent>

      <TabsContent value="shortcuts">
        <SettingRow label={t("shell.search")}><Text class="font-mono text-foreground">Ctrl+K</Text></SettingRow>
      </TabsContent>

      <TabsContent value="about"><AboutUpdate /></TabsContent>
    </Tabs>
  );
}
