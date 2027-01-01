import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.findiary.mobile",
  appName: "FinDiary",
  webDir: "dist",
  backgroundColor: "#0f172a",
  plugins: {
    // Requests go through Android's own HTTP stack. The app runs on
    // https://localhost, so a WebView would drop the API's SameSite=Lax
    // session cookies and need a CORS exception.
    CapacitorHttp: { enabled: true },
    CapacitorCookies: { enabled: true },
    LocalNotifications: { smallIcon: "ic_stat_rupee", iconColor: "#2563EB" },
    // The page draws behind the system bars; see --safe-top in index.css
    SystemBars: { style: "DARK", initialViewportFitValueHint: "cover" },
  },
};

export default config;
