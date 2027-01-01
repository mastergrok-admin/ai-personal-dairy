import { App } from "@capacitor/app";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

/** True inside the Android app, false in a browser. */
export const isNativeApp = Capacitor.isNativePlatform();

/** Android's back button closes an open sheet, then goes back a page, then leaves the app. */
export function initNativeApp(): void {
  if (!isNativeApp) return;
  App.addListener("backButton", ({ canGoBack }) => {
    if (document.getElementById("root")?.hasAttribute("inert")) App.minimizeApp(); // locked
    else if (document.querySelector('[role="dialog"][data-state="open"]')) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    } else if (canGoBack) window.history.back();
    else App.exitApp();
  });
}

/** Keeps the status bar icons readable against the page behind them. */
export function setSystemBarTheme(theme: "dark" | "light"): void {
  if (!isNativeApp) return;
  // Named after the background: "Dark" means light icons
  SystemBars.setStyle({ style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
}
