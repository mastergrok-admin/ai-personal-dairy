import { useRef, useState, type ChangeEvent } from "react";
import { Camera, MessageSquareText } from "lucide-react";
import toast from "react-hot-toast";
import { parseTransactionMessage, type DetectedExpense } from "@diary/shared";
import { Field } from "@/components/ui/page-kit";
import { inputCls } from "@/components/ui/styles";
import { formatINR } from "@/utils/format";

const buttonCls =
  "flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-white/5";

/** Two ways to skip the typing: photograph a bill, or paste a bank message. */
export function ReadExpense({ onRead }: { onRead: (found: DetectedExpense) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [pasting, setPasting] = useState(false);

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same photo can be chosen again
    if (!file) return;
    setReading(true);
    try {
      const { readReceipt } = await import("@/lib/receipt");
      const found = await readReceipt(file);
      if (found) onRead(found);
      else toast.error("No total found. Try a sharper, straight-on photo, or type it in");
    } catch (error) {
      console.error("Could not read the photo:", error);
      toast.error("That photo could not be read");
    } finally {
      setReading(false);
    }
  }

  function handleMessage(text: string) {
    const result = parseTransactionMessage(text);
    if (result.kind === "expense") {
      onRead(result);
      setPasting(false);
    } else if (result.kind === "credit") {
      toast.error(`That message is about ${formatINR(result.amount * 100)} received, not spent`);
    } else {
      toast.error("No payment found in that message");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button type="button" className={buttonCls} disabled={reading} onClick={() => fileRef.current?.click()}>
          <Camera className="h-4 w-4" aria-hidden="true" />
          {reading ? "Reading…" : "Scan bill"}
        </button>
        <button type="button" className={buttonCls} aria-expanded={pasting} onClick={() => setPasting((p) => !p)}>
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          Paste SMS
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Photo of a bill" onChange={handlePhoto} />
      </div>
      {pasting && (
        <Field label="Bank or UPI message" hint="It is read on this device and not saved">
          <textarea
            autoFocus
            rows={3}
            className={inputCls}
            placeholder="Rs.450 debited from A/c XX1234…"
            onPaste={(e) => {
              e.preventDefault();
              handleMessage(e.clipboardData.getData("text"));
            }}
            // Keyboards can insert clipboard text without a paste event
            onChange={(e) => {
              if (e.target.value.length > 20 && !("inputType" in e.nativeEvent && e.nativeEvent.inputType === "insertText")) {
                handleMessage(e.target.value);
              }
            }}
            onBlur={(e) => e.target.value.trim() && handleMessage(e.target.value)}
          />
        </Field>
      )}
    </div>
  );
}
