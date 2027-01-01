import { useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/hooks/useAuth";

interface LockScreenProps {
  name: string;
  onUnlock: () => Promise<void>;
  onSignedOut: () => void;
}

export function LockScreen({ name, onUnlock, onSignedOut }: LockScreenProps) {
  const { logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    onUnlock(); // ask straight away; the button is there for another try
  }, [onUnlock]);

  async function usePassword() {
    setSigningOut(true);
    try {
      await logout();
      onSignedOut();
    } catch {
      // Staying locked matters: the session on this phone may still be valid
      toast.error("Couldn't sign out. Check your connection and try again");
      setSigningOut(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FinDiary is locked"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-ocean-900 px-6 pb-[calc(2rem+var(--safe-bottom))] pt-[calc(6rem+var(--safe-top))] text-white"
    >
      <div className="text-center">
        <p className="text-3xl font-bold">FinDiary</p>
        <p className="mt-2 text-slate-300">Locked to keep your finances private</p>
      </div>
      <button
        type="button"
        onClick={() => onUnlock()}
        className="flex flex-col items-center gap-4 rounded-2xl p-6 text-lg font-medium active:opacity-60"
      >
        <Fingerprint className="h-20 w-20 text-ocean-accent" strokeWidth={1.25} aria-hidden="true" />
        Unlock with your {name}
      </button>
      <button type="button" disabled={signingOut} onClick={usePassword} className="p-3 text-slate-300 underline disabled:opacity-60">
        {signingOut ? "Signing out…" : "Sign in with password instead"}
      </button>
    </div>
  );
}
