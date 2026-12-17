"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useUIStore } from "@/store/ui";

// O assistente (~60 KB) só é necessário depois que o cliente pede ajuda.
// Este gatilho mínimo escuta o mesmo evento "dfl:assist-open", carrega o
// painel e reenvia o evento para o painel recém-montado, sem perder o clique.
let pending: Event | null = null;

const LoadedAssist = dynamic(
  () =>
    import("@/components/layout/DFLAssist").then(({ DFLAssist }) => {
      return function DFLAssistWithReplay() {
        useEffect(() => {
          const event = pending;
          pending = null;
          if (event) {
            window.dispatchEvent(
              event instanceof CustomEvent
                ? new CustomEvent(event.type, { detail: event.detail })
                : new Event(event.type),
            );
          }
        }, []);
        return <DFLAssist />;
      };
    }),
  { ssr: false },
);

export function DFLAssist() {
  const assistOpen = useUIStore((state) => state.assistOpen);
  const [requested, setRequested] = useState(false);
  const mounted = useRef(false);
  mounted.current = requested || assistOpen;

  useEffect(() => {
    const request = (event: Event) => {
      if (mounted.current) return;
      pending = event;
      setRequested(true);
    };
    window.addEventListener("dfl:assist-open", request);
    return () => window.removeEventListener("dfl:assist-open", request);
  }, []);

  return requested || assistOpen ? <LoadedAssist /> : null;
}
