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
    // Light status bar icons, to match the dark window behind them
    SystemBars: { style: "DARK" },
  },
};

export default config;
