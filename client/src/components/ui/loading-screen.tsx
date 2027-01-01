import { useEffect, useState } from "react";

const SLOW_AFTER_MS = 5000;

/** Spinner that explains itself when the server is slow to wake. */
export function LoadingScreen() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
      <p className="text-center text-sm text-slate-600 dark:text-slate-300">
        {slow ? "Starting the server. This can take up to a minute." : <span className="sr-only">Loading</span>}
      </p>
    </div>
  );
}
