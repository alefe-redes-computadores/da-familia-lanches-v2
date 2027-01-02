"use client";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import { peekAdminFocus } from "@/lib/adminFocus";
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { ChevronRight, MapPin, Save } from "lucide-react";
import { db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { recordChange } from "@/lib/changeHistoryClient";
import { BaoNote } from "@/components/ui/BaoNote";
import { AdminSection } from "@/components/admin/ui/AdminSection";
import { ChangeHistory } from "./ChangeHistory";
import { invalidateStoreProfileCache } from "@/hooks/useStoreProfile";
import { DEFAULT_STORE_PROFILE, STORE_PROFILE_DOC, normalizeStoreProfile, storeAddressLine, storeMapsUrl, storeProfileGapField, storeProfileGaps, type StoreProfile } from "@/lib/storeProfile";
import { AdminErrorState, AdminLoadingState } from "@/components/admin/ui/AdminState";
import styles from "./StoreProfileAdmin.module.css";

const FIELDS: { key: keyof StoreProfile; label: string; wide?: boolean; inputMode?: "numeric" | "url"; max: number }[] = [
  { key: "name", label: "Nome da loja", wide: true, max: 60 },
  { key: "description", label: "Descrição curta", wide: true, max: 240 },
  { key: "street", label: "Rua e número", wide: true, max: 120 },
  { key: "district", label: "Bairro", max: 60 },
  { key: "cep", label: "CEP", inputMode: "numeric", max: 9 },
  { key: "city", label: "Cidade", max: 60 },
  { key: "state", label: "Estado", max: 2 },
  { key: "reference", label: "Ponto de referência", wide: true, max: 140 },
  { key: "mapsUrl", label: "Link do Google Maps (opcional)", wide: true, inputMode: "url", max: 300 },
];

/** Cadastro institucional: o que o rodapé, o Bão e os buscadores contam sobre a loja. */
export function StoreProfileAdmin() {
  const [saved, setSaved] = useState<StoreProfile | null>(null);
  const [draft, setDraft] = useState<StoreProfile>(DEFAULT_STORE_PROFILE);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);
  // Chegada pelo Bão Gestor: o cadastro já abre nos campos.
  useEffect(() => { if (peekAdminFocus("anchor") === "cadastro") setOpen(true); }, []);
  useEffect(() => {
    void getDoc(doc(db, "settings", STORE_PROFILE_DOC)).then((snap) => {
      const value = normalizeStoreProfile(snap.exists() ? snap.data() : null);
      setSaved(value); setDraft(value); setMessage("");
    }).catch(() => setMessage("Não consegui carregar o cadastro agora. Nada foi alterado."));
  }, [reload]);

  const gaps = storeProfileGaps(draft);
  const dirty = saved !== null && FIELDS.some(({ key }) => draft[key] !== saved[key]);
  const save = async () => {
    if (!saved || busy) return;
    setBusy(true); setMessage("");
    try {
      const value = normalizeStoreProfile(draft);
      const ref = doc(db, "settings", STORE_PROFILE_DOC);
      const previous = await getDoc(ref).then((snap) => snap.data() ?? null);
      // Quem salvou em outra aba não é sobrescrito sem ver.
      if (previous && FIELDS.some(({ key }) => normalizeStoreProfile(previous)[key] !== saved[key])) {
        setMessage("O cadastro mudou em outro lugar. Recarreguei para você conferir."); setReload((n) => n + 1); return;
      }
      await setDoc(ref, { schemaVersion: 1, ...value, updatedAt: serverTimestamp() });
      recordChange("storeProfile", previous);
      invalidateStoreProfileCache(); setSaved(value); setDraft(value); setMessage("Cadastro da loja salvo."); haptic("success");
    } catch (error) { console.error(error); setMessage("Não foi possível salvar."); haptic("error"); }
    finally { setBusy(false); }
  };

  // Sem leitura confirmada não há valor para mostrar: "desligado" ou zero aqui pareceria cadastro real.
  if (saved === null) return <div className={styles.screen}>{message ? <AdminErrorState message={message} onRetry={() => { setMessage(""); setReload((value) => value + 1); }} /> : <AdminLoadingState compact label="Conferindo o cadastro" />}</div>;
  return <div className={styles.screen}>
    <AdminSection title="Cadastro da loja" aside={gaps.length ? `${gaps.length} a completar` : "Completo"} hint="Aparece no rodapé do site, nas respostas do Bão e nas buscas. Horários ficam acima; WhatsApp e plataformas, em Canais.">
      {saved !== null && gaps.length > 0 && <BaoNote headline="O cliente sente falta disto" action={{ label: "Completar agora", onClick: () => { setOpen(true); flagFieldSoon(`[data-field="store-${storeProfileGapField(gaps[0])}"]`); } }}>{gaps.slice(0, 3).join(" ")}</BaoNote>}
      {!open ? <>
        <a className={styles.preview} href={storeMapsUrl(draft)} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true" />{storeAddressLine(draft)}</a>
        <button type="button" className={styles.edit} disabled={saved === null} onClick={() => setOpen(true)}>Editar cadastro</button>
      </> : <>
      <div className={styles.fields}>
        {FIELDS.map((field) => <label key={field.key} className={field.wide ? styles.wide : undefined}>{field.label}
          <input data-field={`store-${field.key}`} value={draft[field.key]} maxLength={field.max} inputMode={field.inputMode} disabled={saved === null} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
        </label>)}
      </div>
      <a className={styles.preview} href={storeMapsUrl(normalizeStoreProfile(draft))} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true" />{storeAddressLine(normalizeStoreProfile(draft))}</a>
      {message && <p role="status" className={styles.message}>{message}</p>}
      <button type="button" className={styles.save} disabled={!dirty || busy} onClick={() => void save()}><Save size={18} aria-hidden="true" />{busy ? "Salvando…" : dirty ? "Salvar cadastro" : "Sem alterações"}</button>
      <ChangeHistory target="storeProfile" onReverted={() => { invalidateStoreProfileCache(); setReload((n) => n + 1); }} />
      </>}
    </AdminSection>
  </div>;
}

/** Central da loja: o que mora em outra tela se alcança daqui, sem segundo cadastro. */
const ELSEWHERE = [["canais", "Contatos e plataformas", "WhatsApp, Instagram e aplicativos"], ["frete", "Entrega e taxas", "Bairros, valores e frete grátis"], ["catalogo", "Cardápio", "O que está à venda"]] as const;
export function StoreElsewhere({ onOpen }: { onOpen: (area: (typeof ELSEWHERE)[number][0]) => void }) {
  return <div className={styles.screen}>
    <AdminSection title="O resto da loja" hint="Cada informação tem um lugar só.">
      <ul className={styles.elsewhere}>{ELSEWHERE.map(([area, label, detail]) => <li key={area}><button type="button" onClick={() => { haptic("step"); onOpen(area); }}><span><strong>{label}</strong><small>{detail}</small></span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>
    </AdminSection>
  </div>;
}
