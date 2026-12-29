"use client";

import { publicarMudancaNoSite } from "@/lib/publicarCardapio";
import { couponUsageSummary } from "@/lib/adminInsights";
import type { AdminOrder } from "@/lib/adminOrders";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoCoupons } from "@/lib/baoDomains";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { ChevronDown, Pencil, Pause, Play, Plus, RefreshCw, Save, Search, Trash2, X, TicketPercent } from "lucide-react";
import { db } from "@/lib/firebase";
import { normalizeCoupon, type CouponDiscountType, type StoreCoupon } from "@/lib/coupons";
import { adminMoneyBRL, adminMoneyText, adminMoneyTyping, adminPercentText, parseAdminMoney } from "@/lib/admin-money";
import { haptic } from "@/lib/haptics";
import { useAdminConfirm, useAdminFeedback } from "@/components/admin/ui/AdminExperienceProvider";
import { AdminLoadingState } from "@/components/admin/ui/AdminState";
import { useAdminDraft } from "@/components/admin/useAdminDraft";
import { DraftOffer } from "@/components/admin/DraftOffer";
import { clearDraft } from "@/lib/adminDraft";
import { couponMark, couponRestorePatch, type CouponUndo } from "@/lib/couponUndo";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { PublicPromotionsAdmin } from "@/components/admin/PublicPromotionsAdmin";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import styles from "./CouponsAdmin.module.css";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import { AUDIENCE_LABEL, normalizeWelcome, todayInBrazil, type WelcomeCampaign } from "@/lib/welcomeCampaign";

type Editor = {
  originalCode: string;
  code: string;
  description: string;
  active: boolean;
  type: CouponDiscountType;
  value: string;
  minOrder: string;
  startsAt: string;
  expiresAt: string;
  firstPurchaseOnly: boolean;
  stackWithPromotions: boolean;
  maxUses: string;
  perCustomerLimit: string;
};

const emptyEditor = (): Editor => ({
  originalCode: "",
  code: "",
  description: "",
  active: true,
  type: "fixed",
  value: "",
  minOrder: "0,00",
  startsAt: "",
  expiresAt: "",
  firstPurchaseOnly: false,
  stackWithPromotions: true,
  maxUses: "",
  perCustomerLimit: "",
});

const localDateValue = (timestamp: Timestamp | null) => {
  if (!timestamp) return "";
  const date = timestamp.toDate();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const toTimestamp = (value: string) =>
  value ? Timestamp.fromMillis(new Date(value).getTime()) : null;

const sortCoupons = (items: StoreCoupon[]) =>
  [...items].sort((a, b) => a.code.localeCompare(b.code, "pt-BR"));

type CouponFilter = "all" | "active" | "scheduled" | "paused" | "expired";
function couponState(item: StoreCoupon, now: number): Exclude<CouponFilter,"all"> {
  if (!item.active) return "paused";
  if (item.expiresAt && item.expiresAt.toMillis() < now) return "expired";
  if (item.startsAt && item.startsAt.toMillis() > now) return "scheduled";
  return "active";
}
const shortDate = (at: Timestamp) => at.toDate().toLocaleDateString("pt-BR", { dateStyle: "short" });
/** Início e fim juntos: só "Sem validade" escondia desde quando o cupom estava valendo. */
function couponValidity(item: StoreCoupon) {
  const from = item.startsAt ? `Desde ${shortDate(item.startsAt)}` : "", to = item.expiresAt ? `até ${shortDate(item.expiresAt)}` : "";
  if (from && to) return `${from} ${to}`;
  return to ? `Até ${shortDate(item.expiresAt!)}` : from ? `${from} · sem término` : "Sem início nem término";
}
function couponSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g," ");
}
/** Onde o cupom de boas-vindas aparece: lê a faixa configurada em Canais oficiais (mesma autoridade). */
function welcomeVisibility(campaign: WelcomeCampaign, today = todayInBrazil()): string {
  const off = !campaign.enabled || (campaign.startsOn && today < campaign.startsOn) || (campaign.endsOn && today > campaign.endsOn);
  return off ? "Faixa de boas-vindas desligada ou fora da vigência: ative em Canais oficiais para o cliente descobrir o cupom."
    : `Anunciado na faixa de boas-vindas · ${AUDIENCE_LABEL[campaign.audience].toLowerCase()}.`;
}

export function CouponsAdmin({ pedidos = null }: { pedidos?: AdminOrder[] | null }) {
  // Medido nos pedidos carregados neste painel (cancelado não conta); nunca é apresentado como total histórico.
  const usage = useMemo(() => couponUsageSummary(pedidos ?? []), [pedidos]);
  const [welcome, setWelcome] = useState<WelcomeCampaign | null>(null);
  useEffect(() => {
    let alive = true;
    getDoc(doc(db, "settings", "officialChannels"))
      .then((snapshot) => { if (alive) setWelcome(normalizeWelcome(snapshot.data()?.welcome)); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const [coupons, setCoupons] = useState<StoreCoupon[]>([]);
  const [editor, setEditor] = useState<Editor>(emptyEditor);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CouponFilter>("all");
  const [saving, setSaving] = useState(false);
  const [lastChange, setLastChange] = useState<CouponUndo | null>(null);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [menuCode, setMenuCode] = useState<string | null>(null);

  const [editorBase, setEditorBase] = useState("");
  const draftName = editorOpen ? `coupon:${editor.originalCode || "new"}` : null;
  const stored = useAdminDraft<Editor>(draftName, editorOpen ? editor : null, editorBase);
  const openEditor = (next: Editor) => { setEditorBase(JSON.stringify(next)); setEditor(next); };

  const { show } = useAdminFeedback();
  const confirm = useAdminConfirm();

  const load = useCallback(async (manual = false) => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, "Cupons"));
      setCoupons(sortCoupons(snapshot.docs.map((item) => normalizeCoupon(item.id, item.data()))));
      if (manual) {
        show({
          tone: "success",
          title: "Cupons atualizados",
          message: "A lista foi atualizada.",
          key: "coupons-load",
        });
      }
    } catch (error) {
      console.error("[admin/coupons/load]", error);
      show({
        tone: "error",
        title: "Não foi possível carregar os cupons",
        message: "Tente recarregar a lista.",
        key: "coupons-load",
        actionLabel: "Tentar novamente",
        onAction: () => void load(true),
      });
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    void load(false);
  }, [load]);

  const summary = useMemo(() => {
    const totals: Record<CouponFilter, number> = {all: coupons.length, active:0, scheduled:0, paused:0, expired:0};
    const now = Date.now();
    for(const item of coupons) totals[couponState(item,now)] += 1;
    return totals;
  }, [coupons]);
  const filtered = useMemo(() => {
    const now = Date.now();
    const terms = couponSearch(search).split(" ").filter(Boolean);
    return coupons.filter(item => (statusFilter === "all" || couponState(item,now) === statusFilter) &&
      terms.every(term => couponSearch(item.code + " " + item.description).includes(term)));
  }, [coupons, search, statusFilter]);

  const editCoupon = (coupon: StoreCoupon) => {
    haptic("step");
    openEditor({
      originalCode: coupon.code,
      code: coupon.code,
      description: coupon.description,
      active: coupon.active,
      type: coupon.type,
      value:
        coupon.type === "fixed"
          ? adminMoneyText(coupon.value)
          : String(coupon.value),
      minOrder: adminMoneyText(coupon.minOrder),
      startsAt: localDateValue(coupon.startsAt),
      expiresAt: localDateValue(coupon.expiresAt),
      firstPurchaseOnly: coupon.firstPurchaseOnly === true,
      stackWithPromotions: coupon.stackWithPromotions !== false,
      maxUses: coupon.maxUses ? String(coupon.maxUses) : "",
      perCustomerLimit: coupon.perCustomerLimit ? String(coupon.perCustomerLimit) : "",
    });
    setEditorOpen(true);
  };

  const save = async () => {
    const code = editor.code
      .replace(/[^a-z0-9_-]/gi, "")
      .toUpperCase()
      .slice(0, 32);

    const value = parseAdminMoney(editor.value, 0);
    const minOrder = Math.max(0, parseAdminMoney(editor.minOrder, 0));
    const startsAt = toTimestamp(editor.startsAt);
    const expiresAt = toTimestamp(editor.expiresAt);
    const maxUses = Math.max(0, Math.floor(Number(editor.maxUses) || 0)) || null;
    const perCustomerLimit = Math.max(0, Math.floor(Number(editor.perCustomerLimit) || 0)) || null;

    if (!code) {
      flagFieldSoon('[data-field="coupon-code"]');
      show({ tone: "error", title: "Código obrigatório", message: "Informe um código para o cupom.", key: "coupon-editor" });
      return;
    }
    if (value <= 0) {
      flagFieldSoon('[data-field="coupon-value"]');
      show({ tone: "error", title: "Desconto inválido", message: "Informe um desconto maior que zero.", key: "coupon-editor" });
      return;
    }
    if (editor.type === "percent" && value > 100) {
      flagFieldSoon('[data-field="coupon-value"]');
      show({ tone: "error", title: "Porcentagem inválida", message: "Cupom percentual não pode passar de 100%.", key: "coupon-editor" });
      return;
    }
    if (startsAt && expiresAt && expiresAt.toMillis() <= startsAt.toMillis()) {
      flagFieldSoon('input[aria-label="Término"]');
      show({ tone: "error", title: "Validade inválida", message: "O término precisa ficar depois do início.", key: "coupon-editor" });
      return;
    }
    if (editor.originalCode && editor.originalCode !== code) {
      show({ tone: "info", title: "Código permanente", message: "Para trocar o código, crie outro cupom.", key: "coupon-editor" });
      return;
    }

    setSaving(true);
    show({
      tone: "progress",
      title: "Salvando cupom",
      message: code,
      key: "coupon-save",
    });

    try {
      // Só há o que desfazer em cupom que já existia.
      const previous = editor.originalCode ? (await getDoc(doc(db, "Cupons", code))).data() : undefined;
      setLastChange(null);
      await setDoc(
        doc(db, "Cupons", code),
        {
          ativo: editor.active,
          tipo: editor.type,
          valor: value,
          minOrder,
          startsAt,
          expiresAt,
          description: editor.description.trim(),
          firstPurchaseOnly: editor.firstPurchaseOnly,
          stackWithPromotions: editor.stackWithPromotions,
          maxUses,
          perCustomerLimit,
          updatedAt: serverTimestamp(),
          ...(editor.originalCode ? {} : { createdAt: serverTimestamp() }),
        },
        { merge: true },
      );

      const next: StoreCoupon = {
        code,
        active: editor.active,
        type: editor.type,
        value,
        minOrder,
        startsAt,
        expiresAt,
        description: editor.description.trim(),
        firstPurchaseOnly: editor.firstPurchaseOnly,
        stackWithPromotions: editor.stackWithPromotions,
        maxUses,
        perCustomerLimit,
      };

      setCoupons((current) =>
        sortCoupons([
          ...current.filter((coupon) => coupon.code !== code),
          next,
        ]),
      );

      const editing = Boolean(editor.originalCode);
      if (previous) {
        const written = (await getDoc(doc(db, "Cupons", code)).catch(() => null))?.data();
        if (written) setLastChange({ code, label: `${code} alterado`, kind: "saved", previous, mark: couponMark(written) });
      }
      await publicarMudancaNoSite();
      if (draftName) clearDraft(draftName);
      setEditor(emptyEditor());
      setEditorOpen(false);

      show({
        tone: "success",
        title: editing ? "Cupom atualizado" : "Cupom criado",
        message: `${code} já aparece na sua lista.`,
        key: "coupon-save",
      });
    } catch (error) {
      console.error("[admin/coupons/save]", error);
      show({
        tone: "error",
        title: "Não foi possível salvar o cupom",
        message: "Nada foi removido. Tente novamente.",
        key: "coupon-save",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (coupon: StoreCoupon) => {
    if (saving) return;
    const nextActive = !coupon.active;
    setSaving(true);
    try {
      const previous = (await getDoc(doc(db, "Cupons", coupon.code))).data();
      setLastChange(null);
      await setDoc(
        doc(db, "Cupons", coupon.code),
        { ativo: nextActive, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await publicarMudancaNoSite();
      setCoupons((current) =>
        current.map((item) =>
          item.code === coupon.code ? { ...item, active: nextActive } : item,
        ),
      );
      const written = previous ? (await getDoc(doc(db, "Cupons", coupon.code)).catch(() => null))?.data() : undefined;
      if (previous && written) setLastChange({ code: coupon.code, label: `${coupon.code} ${nextActive ? "reativado" : "pausado"}`, kind: "saved", previous, mark: couponMark(written) });
      show({
        tone: "success",
        title: nextActive ? "Cupom reativado" : "Cupom pausado",
        message: coupon.code,
        key: `coupon-${coupon.code}`,
      });
    } catch (error) {
      console.error("[admin/coupons/toggle]", error);
      show({
        tone: "error",
        title: "Não foi possível alterar o cupom",
        message: coupon.code,
        key: `coupon-${coupon.code}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const undoLast = async () => {
    if (saving || !lastChange) return;
    setSaving(true);
    try {
      const ref = doc(db, "Cupons", lastChange.code);
      const current = (await getDoc(ref)).data();
      if (couponMark(current) !== lastChange.mark) {
        show({ tone: "error", title: "Não desfiz", message: "O cupom mudou depois disso. Nada foi alterado.", key: "coupon-undo" });
      } else {
        if (lastChange.kind === "removed") await setDoc(ref, lastChange.previous);
        else await setDoc(ref, { ...couponRestorePatch(lastChange.previous, deleteField()), updatedAt: serverTimestamp() }, { merge: true });
        show({ tone: "success", title: "Mudança desfeita", message: lastChange.code, key: "coupon-undo" });
      }
      setLastChange(null);
      await publicarMudancaNoSite();
      await load(true);
    } catch (error) {
      console.error("[admin/coupons/undo]", error);
      show({ tone: "error", title: "Não foi possível desfazer", message: "Nada foi alterado.", key: "coupon-undo" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (coupon: StoreCoupon) => {
    if (saving) return;
    const approved = await confirm({
      title: `Excluir ${coupon.code}?`,
      message:
        "Pedidos antigos continuam preservando o código utilizado. Esta ação remove apenas o cadastro atual.",
      confirmLabel: "Excluir cupom",
      tone: "danger",
    });
    if (!approved) return;

    setSaving(true);
    try {
      const previous = (await getDoc(doc(db, "Cupons", coupon.code))).data();
      await deleteDoc(doc(db, "Cupons", coupon.code));
      await publicarMudancaNoSite();
      setLastChange(previous ? { code: coupon.code, label: `${coupon.code} excluído`, kind: "removed", previous, mark: couponMark(undefined) } : null);
      setCoupons((current) =>
        current.filter((item) => item.code !== coupon.code),
      );
      if (editor.originalCode === coupon.code) {
        setEditor(emptyEditor());
        setEditorOpen(false);
      }
      show({
        tone: "success",
        title: "Cupom excluído",
        message: `${coupon.code} foi removido.`,
        key: `coupon-${coupon.code}`,
      });
    } catch (error) {
      console.error("[admin/coupons/delete]", error);
      show({
        tone: "error",
        title: "Não foi possível excluir o cupom",
        message: coupon.code,
        key: `coupon-${coupon.code}`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.wrap} data-admin-module="coupons">
      {(editorOpen || Boolean(editor.originalCode)) && <section className={styles.editor} data-open="true">
        <div className={styles.editorHeader}>
          <div>
            <strong><TicketPercent size={17}/>{editor.originalCode ? `Editar ${editor.originalCode}` : "Novo cupom"}</strong>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={() => {
              haptic("step");
              setEditor(emptyEditor());
              setEditorOpen(false);
            }}
          >
            <X size={18} aria-hidden="true"/>
          </button>
        </div>

        {stored.recoverable && <DraftOffer onRecover={() => { if (stored.recoverable) setEditor(stored.recoverable); }} onDiscard={stored.discard} />}
        <div className={styles.editorBody}>
          <div className={styles.grid}>
            <h4>Desconto</h4>
            <label className={styles.wide}>
              <span>Código</span>
              <input
                data-field="coupon-code"
                value={editor.code}
                disabled={Boolean(editor.originalCode)}
                placeholder="Ex.: FAMILIA10"
                onChange={(event) =>
                  setEditor((state) => ({
                    ...state,
                    code: event.target.value.toUpperCase(),
                  }))
                }
              />
            </label>

            <div><AdminChoiceSelect label="Tipo de desconto" value={editor.type} onChange={(type:CouponDiscountType)=>setEditor(state=>({...state,type}))} options={[
              {value:"fixed",label:"Valor em R$"},{value:"percent",label:"Porcentagem"}
            ]}/></div>

            <label>
              <span>{editor.type === "percent" ? "Desconto (%)" : "Valor (R$)"}</span>
              <input
                placeholder={editor.type === "percent" ? "0" : "0,00"}
                inputMode="decimal"
                data-field="coupon-value"
                value={editor.value}
                onChange={(event) =>
                  setEditor((state) => ({
                    ...state,
                    value:
                      state.type === "fixed"
                        ? adminMoneyTyping(event.target.value)
                        : adminPercentText(event.target.value),
                  }))
                }
                onBlur={() =>
                  editor.type === "fixed" &&
                  setEditor((state) => ({
                    ...state,
                    value: adminMoneyText(state.value),
                  }))
                }
              />
            </label>

            <label className={styles.wide}>
              <span>Pedido mínimo (R$)</span>
              <input
                inputMode="decimal"
                value={editor.minOrder}
                onChange={(event) =>
                  setEditor((state) => ({
                    ...state,
                    minOrder: adminMoneyTyping(event.target.value),
                  }))
                }
                onBlur={() =>
                  setEditor((state) => ({
                    ...state,
                    minOrder: adminMoneyText(state.minOrder),
                  }))
                }
              />
            </label>

            <h4 data-divided>Regras de utilização</h4>

            <AdminSwitch label="Somente primeira compra" detail="Clientes que nunca pediram" checked={editor.firstPurchaseOnly} onChange={(firstPurchaseOnly) => setEditor((state) => ({ ...state, firstPurchaseOnly }))} />

            <AdminSwitch label="Aceitar itens promocionais" detail="Permitir acumular com promoções" checked={editor.stackWithPromotions} onChange={(stackWithPromotions) => setEditor((state) => ({ ...state, stackWithPromotions }))} />

            <label>
              <span>Limite total</span>
              <input
                placeholder="Sem limite"
                inputMode="numeric"
                value={editor.maxUses}
                onChange={(event) => setEditor((state) => ({ ...state, maxUses: event.target.value.replace(/\D/g, "").slice(0, 7) }))}
              />
            </label>

            <label>
              <span>Por cliente</span>
              <input
                placeholder="Sem limite"
                inputMode="numeric"
                value={editor.perCustomerLimit}
                onChange={(event) => setEditor((state) => ({ ...state, perCustomerLimit: event.target.value.replace(/\D/g, "").slice(0, 4) }))}
              />
            </label>

            <h4 data-divided>Validade</h4>

            <label>
              <span>Início</span>
              <AdminDateField placeholder="Definir data" label="Início" type="datetime-local" value={editor.startsAt} onChange={(v) => setEditor((state) => ({
                    ...state,
                    startsAt: v,
                  }))} />
            </label>

            <label>
              <span>Término</span>
              <AdminDateField placeholder="Definir data" label="Término" type="datetime-local" value={editor.expiresAt} onChange={(v) => setEditor((state) => ({
                    ...state,
                    expiresAt: v,
                  }))} />
            </label>
          </div>

          <label className={styles.full}>
            <span>Descrição opcional</span>
            <textarea
              placeholder="Descrição da campanha"
              rows={2}
              value={editor.description}
              onChange={(event) =>
                setEditor((state) => ({
                  ...state,
                  description: event.target.value,
                }))
              }
            />
          </label>

          <AdminSwitch label="Cupom ativo" detail="Desative sem apagar a configuração" checked={editor.active} onChange={(active) => { haptic("step"); setEditor((state) => ({ ...state, active })); }} />

          <button
            className={styles.primary}
            type="button"
            data-admin-action="primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving
              ? "Salvando…"
              : <><Save size={15}/>{editor.originalCode ? "Salvar alterações" : "Criar cupom"}</>}
          </button>
        </div>
      </section>}

      {lastChange && <p className={styles.undoBar} role="status"><span>{lastChange.label}</span><button type="button" disabled={saving} onClick={() => void undoLast()}>Desfazer</button></p>}
      {!loading && !editorOpen && welcome && (() => { const finding = baoCoupons({ welcomeOn: welcome.enabled && (!welcome.startsOn || todayInBrazil() >= welcome.startsOn) && (!welcome.endsOn || todayInBrazil() <= welcome.endsOn), active: coupons.filter((item) => couponState(item, Date.now()) === "active").map((item) => ({ code: item.code, expiresAt: item.expiresAt?.toMillis() ?? null })), now: Date.now() }); return finding && <BaoNote headline={finding.title} tag={finding.tag} action={{ label: finding.action!, onClick: () => { const coupon = coupons.find((item) => item.code === finding.code); if (coupon) return editCoupon(coupon); haptic("step"); openEditor(emptyEditor()); setEditorOpen(true); } }}><p>{finding.text}</p></BaoNote>; })()}
      <section className={styles.listCard}>
        <div className={styles.listHeader}>
          <div className={styles.listTitle}>
            <strong>Seus cupons</strong>
            <span>{loading ? "Carregando cupons…" : <>{coupons.length} {coupons.length === 1 ? "cadastrado" : "cadastrados"} · {summary.active} {summary.active === 1 ? "ativo" : "ativos"}{pedidos && usage.monthUses > 0 ? ` · ${usage.monthUses} ${usage.monthUses === 1 ? "uso" : "usos"} no mês` : ""}</>}</span>
          </div>
          <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.reload}
            disabled={loading}
            aria-label="Recarregar cupons"
            title="Recarregar"
            onClick={() => void load(true)}
          >
            <RefreshCw size={17}/>
          </button>
          {!editorOpen && !editor.originalCode && <button
            type="button"
            className={styles.createCoupon}
            onClick={() => {
              haptic("step");
              openEditor(emptyEditor());
              setEditorOpen(true);
            }}
          >
            <Plus size={16}/>Criar
          </button>}
          </div>
        </div>

        {coupons.length > 4 && <div className={styles.toolsRow}>
          <label className={styles.searchBox}>
            <Search size={16}/>
            <input
              type="search"
              placeholder="Código ou descrição"
              aria-label="Buscar cupom"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>}

        {new Set(coupons.map((c) => couponState(c, Date.now()))).size > 1 && <div className={styles.statusFilters} role="group" aria-label="Filtrar situação de cupons">
          {([ ["all","Todos"], ["active","Ativos"], ["scheduled","Agendados"], ["paused","Pausados"], ["expired","Expirados"] ] as const).filter(([key]) => key === "all" || summary[key] > 0).map(([key,title]) => <button key={key} type="button" aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}><span>{title}</span><b>{summary[key]}</b></button>)}
        </div>}
        {(search || statusFilter !== "all") && <div className={styles.filterInfo} role="status"><span>{filtered.length} de {coupons.length} cupons</span><button type="button" onClick={() => {setSearch("");setStatusFilter("all");}}>Limpar filtros</button></div>}
        {loading
          ? <AdminLoadingState label="Carregando cupons" compact />
          : <div className={styles.list}>
              {filtered.length === 0
                ? <div className={styles.empty}>{coupons.length ? "Nenhum cupom encontrado." : "Nenhum cupom ainda. Toque em Criar para fazer o primeiro."}</div>
                : filtered.map((coupon) => {
                    const currentState = couponState(coupon, Date.now());
                    const status = currentState === "paused" ? "Pausado" : currentState === "expired" ? "Expirado" : currentState === "scheduled" ? "Agendado" : "Ativo";

                    return (
                      <article className={styles.coupon} data-status={currentState} key={coupon.code}>
                        <div className={`${styles.couponTop} ${styles.couponRow}`}>
                          <span className={styles.couponIcon} aria-hidden="true"><TicketPercent size={22}/></span>
                          <div className={styles.couponInfo}>
                            <strong>{coupon.code}</strong>
                            <p className={styles.meta}>
                              <span className={styles.statusPill} data-status={currentState}>{status}</span>
                              {coupon.minOrder > 0 ? <span>Mínimo {adminMoneyBRL(coupon.minOrder)}</span> : null}
                              <span>{couponValidity(coupon)}</span>
                            </p>
                            {coupon.description ? <small className={styles.couponDesc}>{coupon.description}</small> : null}
                            {pedidos && usage.byCode.get(coupon.code) ? <small className={styles.couponDesc}>{usage.byCode.get(coupon.code)!.uses} {usage.byCode.get(coupon.code)!.uses === 1 ? "uso" : "usos"} · {adminMoneyBRL(usage.byCode.get(coupon.code)!.discount)} de desconto nos pedidos carregados</small> : null}
                            {coupon.code === WELCOME_COUPON_CODE && currentState === "active" && welcome ? <small className={styles.couponDesc} data-testid="coupon-visibility">{welcomeVisibility(welcome)}</small> : null}
                          </div>
                          <b className={styles.couponValue}>
                            {coupon.type === "percent" ? `${coupon.value}%` : adminMoneyBRL(coupon.value)}
                          </b>
                          <button
                            type="button"
                            className={styles.menuButton}
                            aria-label={`Ações de ${coupon.code}`}
                            aria-expanded={menuCode === coupon.code}
                            onClick={() => setMenuCode(menuCode === coupon.code ? null : coupon.code)}
                            onKeyDown={(event) => { if (event.key === "Escape") setMenuCode(null); }}
                          >
                            <ChevronDown size={18} aria-hidden="true"/>
                          </button>
                        </div>

                        {menuCode === coupon.code && <div className={styles.actions} role="group" aria-label={`Ações de ${coupon.code}`}>
                          <button
                            type="button"
                            onClick={() => { setMenuCode(null); editCoupon(coupon); }}
                          >
                            <Pencil size={14}/>Editar
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => { setMenuCode(null); void toggle(coupon); }}
                          >
                            {coupon.active
                              ? <><Pause size={14}/>Pausar</>
                              : <><Play size={14}/>Reativar</>}
                          </button>
                          <button
                            type="button"
                            data-admin-action="danger"
                            disabled={saving}
                            onClick={() => { setMenuCode(null); void remove(coupon); }}
                          >
                            <Trash2 size={14}/>Excluir
                          </button>
                        </div>}
                      </article>
                    );
                  })}
            </div>}
      </section>
      {!editorOpen && !editor.originalCode && !loading && <PublicPromotionsAdmin coupons={coupons} />}
    </div>
  );
}
