import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { App } from "@capacitor/app";
import { LockScreen } from "@/components/features/auth/LockScreen";
import { checkBiometrics, confirmIdentity, type Biometrics } from "@/lib/biometrics";
import { isNativeApp } from "@/lib/platform";

const LOCK_KEY = "appLock";
/** Time to copy a code from a message without being locked out */
export const LOCK_AFTER_MS = 60_000;

interface AppLockContextType extends Biometrics {
  enabled: boolean;
  /** Both ask for the fingerprint first. Resolve to false if it wasn't confirmed. */
  enable: () => Promise<boolean>;
  disable: () => Promise<boolean>;
}

const AppLockContext = createContext<AppLockContextType | null>(null);

export function AppLockProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => isNativeApp && localStorage.getItem(LOCK_KEY) === "on");
  const [locked, setLocked] = useState(enabled);
  // Nothing behind the lock loads until the first unlock
  const [opened, setOpened] = useState(!enabled);
  const [biometrics, setBiometrics] = useState<Biometrics>({ available: false, name: "fingerprint" });
  const prompting = useRef(false);

  useEffect(() => {
    if (isNativeApp) checkBiometrics().then(setBiometrics).catch(() => {});
  }, []);

  const confirm = useCallback(async (subtitle: string) => {
    if (prompting.current) return false;
    prompting.current = true;
    try {
      return await confirmIdentity(subtitle);
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let leftAt: number | null = null;
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) {
        // The system prompt itself sends the app to the background
        if (!prompting.current) leftAt = Date.now();
      } else {
        if (leftAt !== null && Date.now() - leftAt >= LOCK_AFTER_MS) setLocked(true);
        leftAt = null;
      }
    });
    return () => {
      listener.then((l) => l.remove());
    };
  }, [enabled]);

  useEffect(() => {
    // Keep the keyboard and screen readers out of the page behind the lock
    document.getElementById("root")?.toggleAttribute("inert", locked);
    if (locked && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [locked]);

  const open = useCallback(() => {
    setLocked(false);
    setOpened(true);
  }, []);

  const unlock = useCallback(async () => {
    if (await confirm("Unlock to see your finances")) open();
  }, [confirm, open]);

  const save = useCallback((on: boolean) => {
    if (on) localStorage.setItem(LOCK_KEY, "on");
    else localStorage.removeItem(LOCK_KEY);
    setEnabled(on);
  }, []);

  const enable = useCallback(async () => {
    const ok = await confirm("Confirm to turn on app lock");
    if (ok) save(true);
    return ok;
  }, [confirm, save]);

  const disable = useCallback(async () => {
    const ok = await confirm("Confirm to turn off app lock");
    if (ok) save(false);
    return ok;
  }, [confirm, save]);

  /** Way in without a fingerprint: signs out, so the password is needed instead. */
  const signOutInstead = useCallback(() => {
    save(false);
    open();
  }, [save, open]);

  return (
    <AppLockContext.Provider value={{ ...biometrics, enabled, enable, disable }}>
      {opened && children}
      {locked && createPortal(<LockScreen name={biometrics.name} onUnlock={unlock} onSignedOut={signOutInstead} />, document.body)}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockContextType {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error("useAppLock must be used within AppLockProvider");
  return ctx;
}
