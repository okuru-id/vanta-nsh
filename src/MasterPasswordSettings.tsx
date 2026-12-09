import { signal, View, Text, type JSX } from "nsh";
import { Vpn } from "vanta-native";
import { PasswordInput, Button, Dialog } from "./ui";
import { SettingRow } from "./SettingRow";
import { t } from "./i18n";
import { useVpnStore } from "./store";

const MIN = 8;

type Mode = "enable" | "change" | "disable" | null;

/**
 * Pengaturan master password: pasang, ganti, atau lepas.
 */
export function MasterPasswordSettings(props: { class?: string }): JSX.Element {
  const store = useVpnStore();
  const mode = signal<Mode>(null);
  const current = signal("");
  const next = signal("");
  const repeat = signal("");
  const error = signal("");
  const busy = signal(false);

  const masterEnabled = () => store.masterStatus()?.enabled ?? false;

  const title = () => {
    switch (mode()) {
      case "enable":
        return t("Pasang master password");
      case "change":
        return t("Ganti master password");
      case "disable":
        return t("Lepas master password");
      default:
        return "";
    }
  };

  const problem = () => {
    if (mode() === "disable") return "";
    if (next() && next().length < MIN) return t("security.minChars");
    if (repeat() && repeat() !== next()) return t("security.passwordMismatch");
    return "";
  };

  const ready = () => {
    if (busy() || problem()) return false;
    if (mode() !== "enable" && !current()) return false;
    return (
      mode() === "disable" || (next().length >= MIN && next() === repeat())
    );
  };

  function open(m: NonNullable<Mode>) {
    current.set("");
    next.set("");
    repeat.set("");
    error.set("");
    mode.set(m);
  }

  async function submit() {
    if (!ready()) return;
    busy.set(true);
    error.set("");
    try {
      const m = mode();
      if (m === "enable") {
        await Vpn.masterEnable(next());
      } else if (m === "change") {
        await Vpn.masterChange(current(), next());
      } else if (m === "disable") {
        await Vpn.masterDisable(current());
      }
      store.load();
      mode.set(null);
    } catch (e) {
      error.set(e instanceof Error ? e.message : String(e));
    } finally {
      busy.set(false);
      current.set("");
      next.set("");
      repeat.set("");
    }
  }

  async function lockNow() {
    try {
      Vpn.masterLock();
      store.load();
    } catch (e) {
      error.set(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <SettingRow
        label={t("Master password")}
        description={
          masterEnabled()
            ? t("Koneksi, rahasia, dan pengaturan di vanta.db dienkripsi. Vanta meminta password ini setiap kali dibuka.")
            : t("Enkripsi koneksi, rahasia, dan pengaturan di vanta.db dengan password yang diminta setiap kali Vanta dibuka.")
        }
        class={props.class}
      >
        <View class="flex flex-wrap gap-2">
          {masterEnabled() ? (
            <>
              <Button variant="outline" onPress={lockNow} label={`🔒 ${t("security.lockNow")}`} />
              <Button variant="outline" onPress={() => open("change")} label={`🔑 ${t("security.change")}`} />
              <Button variant="outline" class="text-destructive" onPress={() => open("disable")} label={`🗑️ ${t("security.disable")}`} />
            </>
          ) : (
            <Button variant="outline" onPress={() => open("enable")} label={`🔒 ${t("security.enableMaster")}`} />
          )}
        </View>
      </SettingRow>

      <Dialog open={mode() !== null} onOpenChange={(event) => !event.open && !busy() && mode.set(null)}>
        {mode() !== null && (
          <View class="bg-background border border-border rounded-lg shadow-lg p-6 max-w-sm w-full gap-5">
            <View>
              <Text class="text-lg font-semibold">{title()}</Text>
            </View>

            <View class="flex flex-col gap-5">
              {mode() !== "enable" && (
                <View class="gap-1">
                  <Text class="text-sm font-medium">{t("security.currentPassword")}</Text>
                  <PasswordInput
                    value={current()}
                    onChange={({ value }) => current.set(value)}
                  />
                </View>
              )}

              {mode() !== "disable" && (
                <>
                  <View class="gap-1">
                    <Text class="text-sm font-medium">
                      {mode() === "change" ? t("security.newPassword") : t("security.masterPassword")}
                    </Text>
                    <PasswordInput
                      value={next()}
                      onChange={({ value }) => next.set(value)}
                    />
                    <Text class="text-xs text-muted-foreground mt-1">
                      {t("security.helpText")}
                    </Text>
                  </View>

                  <View class="gap-1">
                    <Text class="text-sm font-medium">{t("security.repeatPassword")}</Text>
                    <PasswordInput
                      value={repeat()}
                      onChange={({ value }) => repeat.set(value)}
                    />
                  </View>
                </>
              )}

              {(problem() || error()) && (
                <View class="text-xs text-destructive border border-destructive rounded p-2">
                  <Text>{problem() || error()}</Text>
                </View>
              )}
            </View>

            <View class="flex flex-row gap-2 justify-end">
              <Button variant="outline" disabled={busy()} onPress={() => mode.set(null)} label={t("common.cancel")} />
              <Button
                variant={mode() === "disable" ? "destructive" : "default"}
                disabled={!ready()}
                onPress={submit}
                label={busy() ? "..." : title()}
              />
            </View>
          </View>
        )}
      </Dialog>
    </>
  );
}
