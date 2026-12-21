"use client";
import { useRef,useState } from "react";
import { PencilLine, Minus, Plus } from "lucide-react";
import { auth } from "@/lib/firebase";
import { revisionFingerprint, revisionLines, reviseExistingOrderLines, type RevisionLine } from "@/lib/adminOrderRevision";
import styles from "./AdminOrderRevision.module.css";

const errors:Record<string,string>={
 REVISION_STALE:"O pedido mudou. Feche a revisão e confira a versão atual antes de editar.",
 REVISION_UNAVAILABLE:"O pedido já avançou ou não pode ser revisado por aqui.",
 REVISION_PAYMENT_REVIEW:"A alteração muda o valor. É necessário reconciliar pagamento ou frete antes de editar.",
 REVISION_BENEFIT_REVIEW:"Há oferta vinculada, cupom ou benefício. Preserve a condição comercial.",
 REVISION_COMPOSITION_REVIEW:"A composição deste item precisa de confirmação no catálogo antes de mudar sua quantidade.",
 REVISION_TOTAL_UNVERIFIED:"O valor histórico não confere com os itens. Revise o pedido antes de alterar.",
 REVISION_EMPTY:"Mantenha pelo menos um item ou use a ação de cancelamento do pedido.",
 REVISION_CHANGE_REVIEW:"O valor para troco ficou abaixo do novo total.",
 REVISION_INVALID:"Confira quantidades e observações.",
 REVISION_CONFLICT:"Já existe uma alteração diferente com esta referência. Atualize o pedido.",
};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

export function AdminOrderRevision({order,disabled=false}:{order:Record<string,unknown>;disabled?:boolean}){
 const initial=revisionLines(order);
 const [draft,setDraft]=useState<RevisionLine[]|null>(null);
 const [base,setBase]=useState("");
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [success,setSuccess]=useState(false);
 const attempt=useRef("");
 const locked=useRef(false);
 if(!initial&&!draft&&!feedback)return null;
 const items=Array.isArray(order.itens)?order.itens:[];
 const start=()=>{
   if(!initial)return;
   setBase(revisionFingerprint(order));setDraft(initial);setFeedback("");setSuccess(false);attempt.current=crypto.randomUUID();
 };
 const edit=(index:number,patch:Partial<RevisionLine>)=>{
   if(busy)return;
   setDraft(previous=>previous?.map((row,i)=>i===index?{...row,...patch}:row)??null);
   attempt.current=crypto.randomUUID();setFeedback("");setSuccess(false);
 };
 let preview:ReturnType<typeof reviseExistingOrderLines>|null=null;
 let problem="";
 if(draft){try{preview=reviseExistingOrderLines(order,base,draft);}catch(e){problem=errors[e instanceof Error?e.message:""]??"Revise os dados do pedido."}}
 const save=async()=>{
  if(!draft||!preview?.changed||locked.current||disabled)return;
  locked.current=true;setBusy(true);setFeedback("");
  try{
   const user=auth.currentUser;if(!user)throw Error("AUTH_REQUIRED");
   const res=await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,base,attempt:attempt.current,lines:draft}),signal:AbortSignal.timeout(15000)});
   const payload=await res.json().catch(()=>null);
   if(!res.ok||payload?.ok!==true)throw Error(payload?.error??"REVISION_UNAVAILABLE");
   setDraft(null);setSuccess(true);setFeedback("Pedido revisado. A cozinha recebe somente as alterações para conferência.");
  }catch(e){setSuccess(false);setFeedback(errors[e instanceof Error?e.message:""]??"Não foi possível confirmar a revisão. Tente novamente sem alterar o formulário.")}
  finally{locked.current=false;setBusy(false);}
 };
 return <section className={styles.box} aria-label="Revisão comercial do pedido">
  {!draft?<button type="button" className={styles.open} disabled={disabled||!initial} onClick={start}><PencilLine size={16}/> Revisar itens</button>:<>
   <div className={styles.heading}><strong>Revisar itens</strong><small>Preserve os itens já conferidos. Altere somente o necessário.</small></div>
   {draft.map((line,i)=><div className={styles.line} key={i}>
    <div className={styles.row}><strong>{String(items[i]?.name??"Item")}</strong><div className={styles.stepper}>
      <button type="button" disabled={busy||line.quantity===0} aria-label={"Remover uma unidade de "+String(items[i]?.name??"item")} onClick={()=>edit(i,{quantity:line.quantity-1})}><Minus size={15}/></button>
      <span aria-label="Quantidade">{line.quantity}</span>
      <button type="button" disabled={busy||line.quantity>=99} aria-label={"Adicionar uma unidade de "+String(items[i]?.name??"item")} onClick={()=>edit(i,{quantity:line.quantity+1})}><Plus size={15}/></button>
    </div></div>
    {line.quantity===0?<small>Item será removido.</small>:<label className={styles.note}>Observação<textarea disabled={busy} maxLength={500} value={line.observation} onChange={e=>edit(i,{observation:e.target.value})} rows={2}/></label>}
   </div>)}
   {problem?<p role="status" className={styles.warning}>{problem}</p>:preview&&<div className={styles.total}><span>Total do pedido</span><strong>{money(preview.total)}</strong></div>}
   <div className={styles.actions}><button type="button" disabled={busy} onClick={()=>{setDraft(null);setFeedback("");}}>Voltar</button><button type="button" disabled={busy||disabled||!preview?.changed} onClick={()=>void save()}>{busy?"Salvando…":"Confirmar revisão"}</button></div>
  </>}
  {feedback&&<p role={success?"status":"alert"} className={success?styles.success:styles.warning}>{feedback}</p>}
 </section>
}
