import { useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/modal";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { useAppLock } from "@/hooks/useAppLock";

const ASKED_KEY = "appLockAsked";

/** Offers app lock once, after signing in on a phone with a fingerprint set up. */
export function AppLockOffer() {
  const { available, enabled, enable, name } = useAppLock();
  const [asked, setAsked] = useState(() => localStorage.getItem(ASKED_KEY) === "yes");

  function close() {
    localStorage.setItem(ASKED_KEY, "yes");
    setAsked(true);
  }

  return (
    <Modal
      open={available && !enabled && !asked}
      onClose={close}
      title={`Unlock FinDiary with your ${name}?`}
      description="The app will ask for it when you open it or come back after a minute. You can change this under Account."
    >
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          Not now
        </button>
        <ShimmerButton
          onClick={async () => {
            if (!(await enable())) return;
            close();
            toast.success("App lock is on");
          }}
        >
          Turn on
        </ShimmerButton>
      </div>
    </Modal>
  );
}
