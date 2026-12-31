import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/** True inside the Android app, false in a browser. */
export const isNativeApp = Capacitor.isNativePlatform();

/** Android's back button goes back a page, and leaves the app from the first one. */
export function initNativeApp(): void {
  if (!isNativeApp) return;
  App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  });
}
