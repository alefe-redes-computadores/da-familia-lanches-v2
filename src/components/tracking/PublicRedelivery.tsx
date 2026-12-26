"use client";

import { useEffect, useState } from "react";
import { RedeliveryBox } from "@/components/ui/RedeliveryBox";
import type { RedeliveryView } from "@/lib/redelivery";

/** Só aparece quando o servidor confirma que este link ainda pode pedir nova tentativa. */
export function PublicRedelivery({ onVisible }: { onVisible?: (visible: boolean) => void }) {
  const [view, setView] = useState<RedeliveryView | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch("/acompanhar/api/redelivery", { cache: "no-store", credentials: "same-origin" })
      .then((response) => response.ok ? response.json() as Promise<{ redelivery?: RedeliveryView | null }> : null)
      .then((data) => { if (alive && data?.redelivery) setView(data.redelivery); })
      .catch(() => null);
    return () => { alive = false; };
  }, []);
  const visible = Boolean(view);
  useEffect(() => { onVisible?.(visible); return () => onVisible?.(false); }, [visible, onVisible]);
  return view ? <RedeliveryBox orderId="" view={view} publicLink onChange={setView} /> : null;
}
