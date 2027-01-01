import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { AppLockProvider } from "./hooks/useAppLock";
import { ThemeProvider } from "./hooks/useTheme";
import App from "./App";
import { initNativeApp } from "./lib/platform";
import "./styles/index.css";

initNativeApp();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AppLockProvider>
            <App />
          </AppLockProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
