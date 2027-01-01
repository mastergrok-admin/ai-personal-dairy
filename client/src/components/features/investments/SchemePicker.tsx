import { useEffect, useState } from "react";
import type { SchemeOption } from "@diary/shared";
import { Field } from "@/components/ui/page-kit";
import { inputCls } from "@/components/ui/styles";
import { apiResult } from "@/services/api";

const SEARCH_DELAY_MS = 400;

/** Links a fund to its published scheme, so its price updates by itself. */
export function SchemePicker({ code, onChange }: { code: string; onChange: (scheme: SchemeOption | null) => void }) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<SchemeOption[] | null>(null);

  useEffect(() => {
    if (query.trim().length < 3) {
      setOptions(null);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      const res = await apiResult<SchemeOption[]>(`/prices/schemes?q=${encodeURIComponent(query.trim())}`);
      if (current) setOptions(res.success ? res.data : null);
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  if (code) {
    return (
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Price updates daily (scheme {code}).{" "}
        <button type="button" className="font-medium text-blue-600 underline dark:text-ocean-accent" onClick={() => onChange(null)}>Change scheme</button>
      </p>
    );
  }
  return (
    <div>
      <Field label="Find the scheme, for daily prices (optional)" hint="Direct and Regular plans are different schemes">
        <input className={inputCls} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="parag parikh flexi direct growth" />
      </Field>
      {options && (
        <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
          {options.length === 0 && <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">No schemes match</li>}
          {options.map((o) => (
            <li key={o.code}>
              <button type="button" onClick={() => onChange(o)} className="w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5">
                {o.name} <span className="text-slate-500 dark:text-slate-400">₹{o.nav}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
