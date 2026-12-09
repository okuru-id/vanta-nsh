import { signal, View, Text, type JSX } from "nsh";
import { Vpn } from "vanta-native";
import { PasswordInput, Button } from "./ui";
import { AppLogo } from "./AppLogo";
import { t } from "./i18n";

/**
 * Lock screen: unlock dengan master password atau hapus data terenkripsi.
 */
export function LockScreen(props: {
  onUnlocked?: () => void;
  onReset?: () => void;
  class?: string;
}): JSX.Element {
  const password = signal("");
  const error = signal("");
  const busy = signal(false);
  const showResetConfirm = signal(false);

  async function unlock() {
    if (!password() || busy()) return;
    busy.set(true);
    error.set("");
    try {
      await Vpn.masterUnlock(password());
      password.set("");
      props.onUnlocked?.();
    } catch (e) {
      error.set(e instanceof Error ? e.message : String(e));
      password.set("");
    } finally {
      busy.set(false);
    }
  }

  async function reset() {
    busy.set(true);
    try {
      Vpn.masterReset();
      props.onReset?.();
    } catch (e) {
      error.set(e instanceof Error ? e.message : String(e));
      showResetConfirm.set(false);
    } finally {
      busy.set(false);
    }
  }

  return (
    <View class={`flex-1 z-[100] flex flex-col bg-background text-foreground ${props.class || ""}`}>
      <View class="flex h-12 shrink-0 items-center justify-end pr-2" />

      <View class="flex flex-1 items-center justify-center p-6">
        {!showResetConfirm() ? (
          <View class="w-full max-w-sm gap-6">
            <View class="flex flex-col justify-center items-center gap-3 text-center">
              <AppLogo class="size-12 text-primary" />
              <Text class="text-xl font-semibold">{t("lock_screen.vanta_locked")}</Text>
              <Text class="text-sm text-muted-foreground">
                {t("security.unlockPrompt")}
              </Text>
            </View>

            <View class={error() ? "border border-destructive rounded p-2" : ""}>
              <Text class="text-sm font-medium">{t("security.masterPassword")}</Text>
              <PasswordInput
                value={password()}
                onChange={({ value }) => password.set(value)}
                autoFocus
              />
              {error() && <Text class="text-xs text-destructive mt-1">{error()}</Text>}
            </View>

            <Button
              disabled={!password() || busy()}
              onPress={unlock}
              label={busy() ? "..." : t("common.unlock")}
            />

            <Button
              variant="ghost"
              class="justify-self-center text-muted-foreground"
              onPress={() => showResetConfirm.set(true)}
              label={t("security.forgotPassword")}
            />
          </View>
        ) : (
          <View class="w-full max-w-sm gap-5">
            <View class="flex flex-col justify-center items-center gap-3 text-center">
              <Text class="size-10 text-destructive">⚠️</Text>
              <Text class="text-xl font-semibold">{t("security.deleteTitle")}</Text>
              <Text class="text-sm text-muted-foreground">
                {t("security.deletePrompt")}
              </Text>
            </View>

            {error() && <Text class="text-xs text-destructive border border-destructive rounded p-2">{error()}</Text>}

            <Button
              variant="destructive"
              disabled={busy()}
              onPress={reset}
              label={busy() ? "..." : t("security.deleteAction")}
            />

            <Button
              variant="outline"
              disabled={busy()}
              onPress={() => showResetConfirm.set(false)}
              label={t("common.cancel")}
            />
          </View>
        )}
      </View>
    </View>
  );
}
