"use client";

/** Perfil, endereços salvos e busca por CEP. */
import { addressKey } from "@/lib/savedAddresses";
import { useEffect } from "react";
import { type SavedAddress } from "@/lib/userProfile";
import { inspectDistrict } from "@/lib/addressIntelligence";
import { recoverSavedDistrictForExactAddress } from "@/lib/addressDraftRepair";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";
import { getOrderScheduleSlots } from "@/lib/orderScheduling";
import { normalizeText } from "@/components/checkout/checkoutShared";
import type { useCheckoutStore } from "@/components/checkout/useCheckoutStore";

export function useCheckoutAddress(m: ReturnType<typeof useCheckoutStore>) {
  const { currentUser, profile, profileLoading, hydratedProfileRef, customerEditingRef, submittingRef, statusRefreshBusyRef, numberInputRef, districtManuallyEditedRef, cepLookupRef, cepRequestRef, setLoading, setCustomerName, setUserPhone, cep, setCep, rua, setRua, bairro, setBairro, numero, setNumero, complemento, setComplemento, setReferencia, manualMode, setManualMode, setCepExpanded, setAddressPickerOpen, addressEditorOpen, setAddressEditorOpen, selectedAddressId, setSelectedAddressId, setDeliveryStatus, configuredDistricts, setErrorMessage, setShopClosed, setOperationMode, setTestOrderAccess, setScheduleSlots, setScheduledFor, setScheduleError, isPickup, calculateDeliveryFee } = m;
  useEffect(() => {
    if (!currentUser || profileLoading) return;
    const hydrationKey = JSON.stringify({
      uid: currentUser.uid,
      version: profile?.profileVersion ?? 0,
      name: profile?.name ?? "",
      phone: profile?.phone ?? "",
      address: profile?.address ?? null,
      addresses: profile?.addresses ?? [],
    });
    if (hydratedProfileRef.current === hydrationKey) return;
    hydratedProfileRef.current = hydrationKey;
    if (customerEditingRef.current) {
      // Um rascunho antigo nao pode impedir a recuperacao do bairro do MESMO endereco.
      // Nunca recuperar se o cliente ja editou manualmente o campo.
      const known = profile?.addresses?.find(a => a.isDefault) || profile?.addresses?.[0] || profile?.address;
      const recovered = known && !districtManuallyEditedRef.current
        ? recoverSavedDistrictForExactAddress(
            { street: rua, number: numero, cep, district: bairro }, known,
          )
        : null;
      if (recovered && inspectDistrict(recovered, configuredDistricts).valid) {
        setBairro(recovered);
        setManualMode(true);
        // R20: hidratacao tardia nao fecha o formulario enquanto usuario edita.
        void calculateDeliveryFee(recovered);
      }
      return;
    }

    setCustomerName(profile?.name || currentUser?.displayName || "");
    setUserPhone(profile?.phone || "");
    const saved=profile?.addresses?.find(a=>a.isDefault)||profile?.addresses?.[0]||profile?.address;
    setCep(saved?.cep||""); setRua(saved?.street||""); setNumero(saved?.number||""); setBairro(saved?.district||""); setComplemento(saved?.complement||""); setReferencia(saved?.reference||"");
    if(saved?.street||saved?.district){setSelectedAddressId(saved.id||"address-1");setManualMode(true);setAddressEditorOpen(!inspectDistrict(saved.district).valid);if(saved.district && inspectDistrict(saved.district).valid)void calculateDeliveryFee(saved.district);}else setAddressEditorOpen(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, profile, profileLoading]);
  const selectSavedAddress=(a:SavedAddress)=>{customerEditingRef.current=true;setSelectedAddressId(a.id);setCep(a.cep);setRua(a.street);setNumero(a.number);setBairro(a.district);setComplemento(a.complement);setReferencia(a.reference);setManualMode(true);setAddressPickerOpen(false);setAddressEditorOpen(!inspectDistrict(a.district).valid);if(a.district && inspectDistrict(a.district).valid)void calculateDeliveryFee(a.district);};
  const startNewCheckoutAddress=()=>{customerEditingRef.current=true;setSelectedAddressId("");setCep("");setRua("");setNumero("");setBairro("");setComplemento("");setReferencia("");setManualMode(true);setCepExpanded(false);setAddressPickerOpen(false);setAddressEditorOpen(true);setDeliveryStatus("");};
  const savedAddresses = profile?.addresses || [];
  const selectedSavedAddress = savedAddresses.find((address) => address.id === selectedAddressId);
  const addressLimitReached = savedAddresses.length >= 3;
  const matchingSavedAddress = !isPickup && rua.trim() && numero.trim() && bairro.trim()
    ? savedAddresses.find(a => addressKey(a.district) === addressKey(bairro)
        && addressKey(a.street) === addressKey(rua)
        && addressKey(a.number) === addressKey(numero)
        && addressKey(a.complement || "") === addressKey(complemento || ""))
    : undefined;
  // V60.3: checagem leve, apenas com o checkout visível; sem listener Firestore.
  // O cache de 20 segundos do shopStatus limita leituras entre verificações.
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (!alive || document.visibilityState !== "visible" || statusRefreshBusyRef.current || submittingRef.current) return;
      statusRefreshBusyRef.current = true;
      try {
        const { status, testAccess } = await getCheckoutStoreAccess(currentUser?.email);
        if (!alive) return;
        setOperationMode(status.mode||"");setTestOrderAccess(testAccess);
        const closed = !status.isOpen && !testAccess;
        setShopClosed(closed);
        // O agendamento permanece disponivel mesmo com a loja aberta.
        // Uma falha na consulta de vagas nao bloqueia o pedido imediato.
        try {
          const slots = await getOrderScheduleSlots();
          if (!alive) return;
          setScheduleSlots(slots);
          setScheduledFor(previous => slots.some(slot => slot.value === previous && !slot.disabled) ? previous : "");
          setScheduleError("");
        } catch {
          if (alive) {
            setScheduleSlots([]);
            setScheduleError("Nao foi possivel consultar horarios agora. Pedidos imediatos continuam disponiveis se a loja estiver aberta.");
          }
        }
      } catch {
        // Falha de consulta não equivale a loja aberta.
        if (alive) setScheduleError("Não foi possível atualizar a disponibilidade. Confirme novamente antes de pedir.");
      } finally {
        statusRefreshBusyRef.current = false;
      }
    };
    const onFocus = () => { void refresh(); };
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [currentUser?.email]);
  const handleSearchCep = async () => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setDeliveryStatus("Digite um CEP com 8 números.");
      return;
    }

    const requestId = ++cepRequestRef.current;
    cepLookupRef.current = digits;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: controller.signal });
      if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}`);
      const data = await response.json();
      if (requestId !== cepRequestRef.current) return; // resposta antiga não altera novo endereço
      if (data.erro) {
        setManualMode(true);
        setDeliveryStatus("Não encontramos esse CEP. Você pode continuar normalmente pelo bairro, rua e número.");
        return;
      }
      const city = normalizeText(typeof data.localidade === "string" ? data.localidade : "");
      const uf = String(data.uf || "").toUpperCase();
      if (city !== "patos de minas" || uf !== "MG") {
        setRua(""); setBairro(""); setNumero(""); setManualMode(false);
        setDeliveryStatus("Este CEP fica fora da nossa área de entrega em Patos de Minas.");
        return;
      }
      const nextStreet = typeof data.logradouro === "string" ? data.logradouro : "";
      const nextDistrict = typeof data.bairro === "string" ? data.bairro : "";
      setRua(nextStreet);
      setBairro(nextDistrict);
      const districtVerified = inspectDistrict(nextDistrict).valid;
      setManualMode(true);
      setDeliveryStatus(districtVerified ? "Endereço encontrado. Confira o bairro." : "CEP localizado. Complete ou confirme o nome do bairro antes de continuar.");
      if (districtVerified) await calculateDeliveryFee(nextDistrict);
      window.setTimeout(() => { numberInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); numberInputRef.current?.focus(); }, 80);
    } catch (error) {
      if (requestId !== cepRequestRef.current) return;
      console.error("Erro ao consultar CEP", error);
      cepLookupRef.current = "";
      setManualMode(true);
      setDeliveryStatus(controller.signal.aborted
        ? "A consulta do CEP demorou demais. Confira a conexão ou preencha manualmente."
        : "Não foi possível consultar o CEP. Tente novamente ou preencha manualmente.");
    } finally {
      window.clearTimeout(timer);
      if (requestId === cepRequestRef.current) setLoading(false);
    }
  };
  useEffect(() => {
    if (manualMode || addressEditorOpen === false) return;
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8 || cepLookupRef.current === digits) return;
    cepLookupRef.current = digits;
    void handleSearchCep();
  }, [cep, manualMode, addressEditorOpen]);

  return { ...m, selectSavedAddress, startNewCheckoutAddress, savedAddresses, selectedSavedAddress, addressLimitReached, matchingSavedAddress, handleSearchCep };
}
