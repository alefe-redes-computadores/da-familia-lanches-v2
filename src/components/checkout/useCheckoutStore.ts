"use client";

/** Conexão, situação da loja e agenda publicada. */
import { useEffect } from "react";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";
import { getOrderScheduleSlots } from "@/lib/orderScheduling";
import type { useCheckoutDraft } from "@/components/checkout/useCheckoutDraft";

export function useCheckoutStore(m: ReturnType<typeof useCheckoutDraft>) {
  const { currentUser, setStep, setShopClosed, setOperationMode, setTestOrderAccess, setScheduleSlots, setScheduledFor, setScheduleLoading, setScheduleError, setIsOnline } = m;
  useEffect(()=>{
    const online=()=>setIsOnline(true), offline=()=>setIsOnline(false);
    const syncConnectivity=()=>setIsOnline(navigator.onLine);
    const onVisible=()=>{ if (document.visibilityState === "visible") syncConnectivity(); };
    syncConnectivity();
    window.addEventListener("online",online); window.addEventListener("offline",offline);
    window.addEventListener("pageshow",syncConnectivity);
    window.addEventListener("focus",syncConnectivity);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline);window.removeEventListener("pageshow",syncConnectivity);window.removeEventListener("focus",syncConnectivity);document.removeEventListener("visibilitychange",onVisible);};
  },[]);
  useEffect(() => {
    let alive = true;

    setScheduleLoading(true);
    setScheduleError("");

    void (async () => {
      try {
        const {
          status,
          testAccess,
        } =
          await getCheckoutStoreAccess(
            currentUser?.email,
          );

        if (!alive) return;

        setOperationMode(status.mode||"");setTestOrderAccess(testAccess);
        if(status.mode==="platforms_pickup_only")setStep(1);
        const closedForUser =
          !status.isOpen &&
          !testAccess;

        setShopClosed(
          closedForUser,
        );

        // DFL R293: agendamento e uma escolha independente do status aberto/fechado.
        // O servidor controla a agenda e as vagas; nao selecionar horarios automaticamente.
        const slots = await getOrderScheduleSlots();
        if (!alive) return;
        setScheduleSlots(slots);
        setScheduledFor((current) =>
          slots.some((slot) => slot.value === current && !slot.disabled) ? current : "",
        );
      } catch (error) {
        console.error(
          "Falha ao preparar agendamento",
          error,
        );
        if (alive) {
          setScheduleSlots([]);
          setScheduledFor("");
          setScheduleError(
            "Não foi possível consultar a agenda agora. Tente novamente em instantes.",
          );
        }
      } finally {
        if (alive) {
          setScheduleLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [currentUser?.email]);

  return { ...m };
}
