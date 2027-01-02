"use client";

import { flagField } from "@/lib/fieldFeedback";
import { inspectDistrict } from "@/lib/addressIntelligence";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { duplicateAddresses, unifyAddresses } from "@/lib/savedAddresses";
import { BaoNote } from "@/components/ui/BaoNote";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { cleanAfterSignOut } from "@/store/signOutCleanup";
import { DflButton } from "@/components/ui/DflButton";
import { CustomerEmailPreference } from "@/components/home/CustomerEmailPreference";

import { useEffect, useRef, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useUserProfile } from "@/hooks/useUserProfile";
import {
  formatCEPBR,
  formatPhoneBR,
  MAX_SAVED_ADDRESSES,
  saveUserAddresses,
  saveUserProfile,
  type SavedAddress,
} from "@/lib/userProfile";
import { ClipboardList, Gift, LogOut, Briefcase, Home, MapPin, PlusCircle, ShieldCheck, ChevronRight } from "lucide-react";
import styles from "./AccountModal.module.css";
import { DflNotice } from "@/components/ui/DflNotice";
import { BrandMark } from "@/components/ui/BrandMark";

const digits = (value: string) => value.replace(/\D/g, "");

function addressKind(label:string){
  const name=label.toLowerCase();
  return /casa|lar/.test(name)?"home":/trabalho|serviço|empresa|loja/.test(name)?"work":"other";
}

export function AccountModal() {
  const closeModal = useUIStore((state) => state.closeModal);
  const openModal = useUIStore((state) => state.openModal);
  const orderStats = useCustomerOrderStats();
  const currentUser = useAuthStore((state) => state.currentUser);
  const { profile, loading: profileLoading, confirmed: profileConfirmed } = useUserProfile(currentUser);
  const hydratedRef = useRef("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [district, setDistrict] = useState("");
  const [complement, setComplement] = useState("");
  const [reference, setReference] = useState("");
  const [manualAddress, setManualAddress] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState("");
  // Os mesmos bairros cadastrados que o fechamento do pedido consulta.
  const [configuredDistricts, setConfiguredDistricts] = useState<string[]>([]);
  const [addressLabel, setAddressLabel] = useState("Casa");
  const [saving, setSaving] = useState(false);
  const [searchingCep, setSearchingCep] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!currentUser || profileLoading) return;
    const key = JSON.stringify({
      uid: currentUser.uid,
      profile,
      fallbackName: currentUser.displayName,
    });
    if (hydratedRef.current === key) return;
    hydratedRef.current = key;

    setName(profile?.name || currentUser.displayName || "");
    setPhone(profile?.phone || "");
    setCep(profile?.address.cep || "");
    setStreet(profile?.address.street || "");
    setNumber(profile?.address.number || "");
    setDistrict(profile?.address.district || "");
    setComplement(profile?.address.complement || "");
    setReference(profile?.address.reference || "");
    setManualAddress(Boolean(profile?.address.street || profile?.address.district));
  }, [currentUser, profile, profileLoading]);

  const phoneReady = digits(phone).length === 10 || digits(phone).length === 11;
  const hasAnyAddress = Boolean(
    cep.trim() || street.trim() || number.trim() || district.trim() || complement.trim() || reference.trim(),
  );
  const addressReady = !hasAnyAddress || Boolean(street.trim() && number.trim() && district.trim());
  const cepReady = !cep.trim() || digits(cep).length === 8;
  const nameReady = name.trim().length >= 2;
  const canSave = nameReady && phoneReady && addressReady && cepReady && !saving;
  const hasSavedAddress = Boolean(street.trim() || district.trim());
  const addressLine = hasSavedAddress
    ? [street.trim(), number.trim()].filter(Boolean).join(", ")
    : "Nenhum endereço cadastrado";
  const addressMeta = hasSavedAddress
    ? [district.trim(), cep.trim() ? `CEP ${cep.trim()}` : ""].filter(Boolean).join(" · ")
    : "Cadastre seu endereço para agilizar o checkout.";


  const searchCep = async () => {
    const value = digits(cep);
    setMessage("");
    setError("");
    if (value.length !== 8) {
      setError("Digite um CEP com 8 números.");
      return;
    }

    setSearchingCep(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${value}/json/`);
      if (!response.ok) throw new Error(`ViaCEP ${response.status}`);
      const data = await response.json();
      if (data.erro) {
        setManualAddress(true);
        setError("CEP não encontrado. Você pode preencher o endereço manualmente.");
        return;
      }
      setStreet(typeof data.logradouro === "string" ? data.logradouro : "");
      setDistrict(typeof data.bairro === "string" ? data.bairro : "");
      setManualAddress(!(data.logradouro && data.bairro));
      setMessage("Endereço encontrado. Complete o número e confira os dados.");
    } catch (searchError) {
      console.error("Erro ao consultar CEP no perfil", searchError);
      setManualAddress(true);
      setError("Não foi possível consultar o CEP agora. Preencha manualmente.");
    } finally {
      setSearchingCep(false);
    }
  };

  // G07: mostra o erro e leva ao campo, sem apagar o que foi digitado.
  const fail = (text: string, field: string) => {
    setError(text);
    flagField(document.querySelector<HTMLInputElement>(field));
  };

  const save = async () => {
    setError("");
    setMessage("");
    if (!currentUser) return;
    if (!nameReady) return fail("Informe seu nome.", 'input[autocomplete="name"]');
    if (!phoneReady) return fail("Informe um WhatsApp válido com DDD.", 'input[autocomplete="tel"]');
    if (!cepReady) return fail("Confira o CEP informado.", 'input[data-field="cep"]');
    if (!addressReady) return fail("Para salvar um endereço, preencha rua, número e bairro.", `input[data-field="${!street.trim() ? "street" : !number.trim() ? "number" : "district"}"]`);

    setSaving(true);
    try {
      await saveUserProfile(currentUser, {
        name,
        phone,
        cep,
        street,
        number,
        district,
        complement,
        reference,
      }, "account");
      setMessage("Conta atualizada. Seus próximos pedidos já usarão esses dados.");
    } catch (saveError) {
      console.error("Erro ao salvar perfil", saveError);
      setError("Não foi possível salvar sua conta agora. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const loadDistricts = () => { void getDoc(doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela")).then((snap) => setConfiguredDistricts((Array.isArray(snap.data()?.data) ? snap.data()!.data as { nome?: unknown }[] : []).map((item) => String(item.nome ?? "")).filter(Boolean))).catch(() => undefined); };
  const openAddress = (a: SavedAddress) => { loadDistricts(); setEditingAddressId(a.id); setAddressLabel(a.label); setCep(a.cep); setStreet(a.street); setNumber(a.number); setDistrict(a.district); setComplement(a.complement); setReference(a.reference); setManualAddress(true); setAddressOpen(true); };
  const startNewAddress = () => { if ((profile?.addresses?.length || 0) >= MAX_SAVED_ADDRESSES) return; loadDistricts(); setEditingAddressId(""); setAddressLabel((profile?.addresses?.length || 0) ? "Outro" : "Casa"); setCep(""); setStreet(""); setNumber(""); setDistrict(""); setComplement(""); setReference(""); setManualAddress(false); setAddressOpen(true); };
  const persistAddress = async () => {
    if (!profileConfirmed) return setError("Ainda não li seus endereços. Feche e abra a Conta para tentar de novo.");
    if (!currentUser || !street.trim() || !number.trim() || !district.trim()) return fail("Preencha rua, número e bairro.", `input[data-field="${!district.trim() ? "district" : !street.trim() ? "street" : "number"}"]`);
    // Mesmas regras do fechamento do pedido: criar e editar endereço não aceitam o que o checkout recusa.
    if (!inspectDistrict(district, configuredDistricts).valid) return setManualAddress(true), fail("Use o nome completo do bairro.", 'input[data-field="district"]');
    if (street.trim().length < 4 || streetNeedsClarification(street)) return setManualAddress(true), fail("O nome da rua parece incompleto. Escreva o nome inteiro.", 'input[data-field="street"]');
    if (cep.replace(/\D/g, "").length && cep.replace(/\D/g, "").length !== 8) return fail("Confira o CEP ou deixe em branco.", 'input[data-field="cep"]');
    const list=profile?.addresses || []; const old=list.find(a=>a.id===editingAddressId);
    if (!old && list.length>=MAX_SAVED_ADDRESSES) return setError("Limite de 3 endereços atingido.");
    const next: SavedAddress={id:editingAddressId||`address-${Date.now()}`,label:addressLabel.trim()||"Endereço",cep,street:street.trim(),number:number.trim(),district:district.trim(),complement:complement.trim(),reference:reference.trim(),isDefault:old?.isDefault ?? list.length===0};
    setError("");
    setSaving(true); try { await saveUserAddresses(currentUser,old?list.map(a=>a.id===old.id?next:a):[...list,next]); setMessage("Endereço salvo."); setAddressOpen(false); } catch(e){console.error(e);setError("Não foi possível salvar o endereço.");} finally{setSaving(false);}
  };
  const makeDefault = async (id:string) => { if(currentUser&&profile?.addresses) await saveUserAddresses(currentUser,profile.addresses.map(a=>({...a,isDefault:a.id===id}))); };
  const removeAddress = async (id:string) => { if(!currentUser||!profile?.addresses)return; let list=profile.addresses.filter(a=>a.id!==id); if(list.length&&!list.some(a=>a.isDefault))list=list.map((a,i)=>({...a,isDefault:i===0})); await saveUserAddresses(currentUser,list); setAddressOpen(false); };

  const logout = async () => {
    try {
      const owner = auth.currentUser?.uid;
      await auth.signOut();
      if (owner) cleanAfterSignOut(owner);
      closeModal();
    } catch (logoutError) {
      console.error("Erro ao sair", logoutError);
      setError("Não foi possível sair da conta agora.");
    }
  };

  if (!currentUser) {
    return (
      <ModalBase title="Minha conta" onClose={closeModal}>
        <div className={styles.guest}>
          <div className={styles.guestIcon}><BrandMark /></div>
          <strong>Entre para cuidar da sua conta</strong>
          <p>Seus dados de entrega, pedidos e benefícios ficam vinculados ao seu login.</p>
          <DflButton variant="primary" surface="light" onClick={() => openModal("login", { returnTo: "account" })}>Entrar com Google</DflButton>
        </div>
      </ModalBase>
    );
  }

  const displayName = profile?.name || currentUser.displayName || "Cliente";
  const firstLetter = displayName.trim().slice(0, 1).toUpperCase() || "D";

  return (
    <ModalBase title="Minha conta" onClose={closeModal}>
      <div className={styles.body}>
        <section className={styles.identity}>
          {currentUser.photoURL ? (
            <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" />
          ) : (
            <div className={styles.avatar}>{firstLetter}</div>
          )}
          <div className={styles.identityText}>
            <span>Conta da família</span>
            <strong>{displayName}</strong>
            <small>{currentUser.email}</small>
            <em className={styles.connected}><ShieldCheck size={13} aria-hidden="true"/>Conta conectada</em>
          </div>
        </section>

        {orderStats.initialized && !orderStats.error && orderStats.total > 0 && !(profileConfirmed && duplicateAddresses(profile?.addresses || []).length > 1) && <BaoNote tone="light" action={{ label: "Explorar meus pedidos", onClick: () => openModal("orders") }}>Quer pedir de novo aquele lanche que você gostou? Confiro o preço e a disponibilidade de hoje.</BaoNote>}

        <nav className={styles.accountNav}><button type="button" onClick={() => openModal("orders")}><ClipboardList size={20} aria-hidden="true"/><span>Meus pedidos</span><small>Acompanhe seus pedidos e histórico</small><b><ChevronRight size={18} aria-hidden="true"/></b></button><button type="button" onClick={() => openModal("rewards")}><Gift size={20} aria-hidden="true"/><span>Minhas recompensas</span><small>Cupons e fidelidade</small><b><ChevronRight size={18} aria-hidden="true"/></b></button></nav>

        {error && <div className={styles.stickyNotice}><DflNotice tone="error">{error}</DflNotice></div>}
        {message && <DflNotice tone="success">{message}</DflNotice>}

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div><strong>Seus dados</strong></div>
            <button className={styles.textAction} type="button" onClick={() => setEditingProfile((value) => !value)}>
              {editingProfile ? "Fechar" : "Editar"}
            </button>
          </div>

          {!editingProfile ? (
            <div className={styles.profileSummary}>
              <div><span>Nome</span><strong>{name || displayName}</strong></div>
              <div><span>WhatsApp</span><strong>{phone || "Não informado"}</strong></div>
              <div ><span>E-mail</span><strong>{currentUser.email}</strong></div>
              <small className={profile?.phoneVerified ? styles.verified : styles.unverified}>
                {!profile?.phone ? "Sem WhatsApp cadastrado" : profile.phoneVerified ? "WhatsApp verificado" : "WhatsApp ainda não verificado"}
              </small>
            </div>
          ) : (
            <div className={styles.editor}>
              <label className={styles.label}>
                Nome
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Seu nome" />
              </label>
              <label className={styles.label}>
                WhatsApp
                <input value={phone} onChange={(event) => setPhone(formatPhoneBR(event.target.value))} inputMode="tel" autoComplete="tel" placeholder="(34) 99999-9999" />
              </label>
              <label className={styles.label}>
                E-mail da conta Google
                <input value={currentUser.email || ""} readOnly className={styles.readonly} />
              </label>
              <DflButton variant="primary" surface="light" className={styles.save} type="button" onClick={() => void save()} disabled={!canSave}>
                {saving ? "Salvando…" : "Salvar dados pessoais"}
              </DflButton>
            </div>
          )}
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}><div><strong>Meus endereços</strong></div>{profileConfirmed && <small>{profile?.addresses?.length || 0}/{MAX_SAVED_ADDRESSES}</small>}</div>
          {!profileConfirmed && <p className={styles.privacy} role="status">{profileLoading ? "Lendo seus endereços…" : "Não consegui ler seus endereços agora. Nada foi alterado; feche e abra a Conta para tentar de novo."}</p>}
          {profileConfirmed && duplicateAddresses(profile?.addresses || []).length > 1 && <BaoNote tone="light" headline="Possível endereço repetido" action={{ label: "Unificar endereços", onClick: () => { if (currentUser) void saveUserAddresses(currentUser, unifyAddresses(profile?.addresses || [])).then(() => setMessage("Endereços unificados. CEP e referência foram preservados.")).catch(() => setError("Não foi possível unificar agora.")); } }}><p>{duplicateAddresses(profile?.addresses || []).map((a) => `${a.street}, ${a.number}`).join(" · ")}</p></BaoNote>}
          <div className={styles.wallet}>{(profile?.addresses || []).map(a=><article className={styles.walletCard} key={a.id}><button className={styles.walletMain} type="button" onClick={()=>openAddress(a)}><span className={styles.addressIcon} data-kind={addressKind(a.label)} aria-hidden="true">{addressKind(a.label)==="home"?<Home size={20}/>:addressKind(a.label)==="work"?<Briefcase size={20}/>:<MapPin size={20}/>}</span><span className={styles.addressCopy}><span className={styles.addressTags}><b>{a.label}</b>{a.isDefault&&<em>Principal</em>}</span><strong>{a.street}, {a.number}</strong><small>{a.district}{a.cep?` · CEP ${a.cep}`:""}</small></span><b className={styles.chevron}><ChevronRight size={18} aria-hidden="true"/></b></button>{!a.isDefault&&<button className={styles.defaultAction} type="button" onClick={()=>void makeDefault(a.id)}>Tornar principal</button>}</article>)}{profileConfirmed&&(profile?.addresses?.length||0)<MAX_SAVED_ADDRESSES&&<button className={styles.newAddress} type="button" onClick={startNewAddress}><PlusCircle size={20} aria-hidden="true"/><strong>Adicionar endereço</strong></button>}</div>
          {addressOpen&&<div className={styles.addressEditor}><div className={styles.editorTitle}><div><span>Endereço</span><strong>{editingAddressId?"Editar endereço":"Novo endereço"}</strong></div></div><label className={styles.label}>Nome<input value={addressLabel} onChange={e=>setAddressLabel(e.target.value)} placeholder="Casa, Trabalho, Mãe…"/></label><label className={styles.label}>CEP<div className={styles.cepRow}><input data-field="cep" value={cep} onChange={e=>setCep(formatCEPBR(e.target.value))} placeholder="00000-000" inputMode="numeric"/><button type="button" onClick={()=>void searchCep()} disabled={searchingCep}>{searchingCep?"Buscando…":"Buscar CEP"}</button></div></label><label className={styles.label}>Bairro<input data-field="district" value={district} onChange={e=>{setManualAddress(true);setDistrict(e.target.value)}} readOnly={!manualAddress&&Boolean(district)} className={!manualAddress&&district?styles.readonly:""}/></label><label className={styles.label}>Rua ou avenida<input data-field="street" value={street} onChange={e=>{setManualAddress(true);setStreet(e.target.value)}} readOnly={!manualAddress&&Boolean(street)} className={!manualAddress&&street?styles.readonly:""}/></label><div className={styles.twoColumns}><label className={styles.label}>Número<input data-field="number" value={number} onChange={e=>setNumber(e.target.value)} inputMode="numeric"/></label><label className={styles.label}>Complemento <span>(opcional)</span><input value={complement} onChange={e=>setComplement(e.target.value)}/></label></div><label className={styles.label}>Referência <span>(opcional)</span><input value={reference} onChange={e=>setReference(e.target.value)}/></label><div className={styles.addressEditorActions}><button className={styles.manualButton} type="button" onClick={()=>setManualAddress(v=>!v)}>{manualAddress?"Usar CEP":"Editar manualmente"}</button><DflButton variant="primary" surface="light" className={styles.save} type="button" onClick={()=>void persistAddress()} disabled={saving}>{saving?"Salvando…":"Salvar endereço"}</DflButton></div>{editingAddressId&&<DflButton variant="danger" surface="light" className={styles.deleteAddress} type="button" onClick={()=>void removeAddress(editingAddressId)}>Excluir este endereço</DflButton>}</div>}
        </section>

        <CustomerEmailPreference user={currentUser}/>
        <a className={styles.privacyLink} href="/privacidade"><ShieldCheck size={18} aria-hidden="true"/><span>Privacidade e segurança</span><ChevronRight size={18} aria-hidden="true"/></a>
        <button className={styles.logout} type="button" onClick={() => void logout()} disabled={saving}><LogOut size={18} aria-hidden="true"/>Sair da conta</button>
        <p className={styles.privacy}>Seus dados salvos agilizam seus próximos pedidos.</p>
      </div>
    </ModalBase>
  );
}
