import { cleanup, mount } from "nsh";
import { Application, currentWindow, Window } from "nsh/desktop";
import { App } from "./src/App";
import { createVpnStore } from "./src/store";
import { setupTray } from "./src/tray";

function MainWindow() {
  const win = currentWindow();
  const store = createVpnStore();
  const providers = setupTray(store, win);
  cleanup(Application.on("secondInstance", () => win.focus()));
  return <App store={store} win={win} providers={providers} />;
}

mount(() => (
  <Window id="main" title="Vanta" closeOnPress={false} titleBar={{ style: "hidden" }}>
    <MainWindow />
  </Window>
));
