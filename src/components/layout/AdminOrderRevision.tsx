"use client";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { AdminChoiceSelect } from "@/components/admin/ui/AdminChoiceSelect";
import { useRef,useState } from "react";
import { PencilLine, Plus } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { availableAddonsForProduct } from "@/lib/catalog";
import { auth } from "@/lib/firebase";
import { revisionFingerprint, revisionLines, reviseExistingOrderLines, type RevisionLine } from "@/lib/adminOrderRevision";
import { contentsLine, kitchenLines } from "@/lib/orderComposition";
import styles from "./AdminOrderRevision.module.css";

const errors:Record<string,string>={
 REVISION_STALE:"O pedido mudou. Feche a revisão e confira a versão atual antes de editar.",
 REVISION_PAYMENT_REVIEW:"A alteração muda o valor. É necessário reconciliar pagamento ou frete antes de editar.",
 REVISION_BENEFIT_REVIEW:"Há oferta vinculada, cupom ou benefício. Preserve a condição comercial.",
 REVISION_COMPOSITION_REVIEW:"A composição deste item precisa de confirmação no catálogo antes de mudar sua quantidade.",
 REVISION_TOTAL_UNVERIFIED:"O valor histórico não confere com os itens. Revise o pedido antes de alterar.",
 REVISION_EMPTY:"Mantenha pelo menos um item ou use a ação de cancelamento do pedido.",
 REVISION_CHANGE_REVIEW:"O valor para troco ficou abaixo do novo total.",
 REVISION_INVALID:"Confira quantidades e observações.",
 REVISION_TERMS_REVIEW:"As condições originais de frete ou benefício não estão comprovadas. Preserve o acordo com o cliente.",
 REVISION_CATALOG_REVIEW:"Produto ou adicionais indisponíveis ou configuração incompleta.",
 REVISION_QUOTE_CHANGED:"Os valores mudaram. Consulte a cotação novamente.",
 REVISION_OPERATIONAL_CONFLICT:"O pedido avançou no Entregas ou existe uma revisão operacional em andamento. Nenhum valor foi alterado.",
 REVISION_PENDING:"Há uma revisão ainda não concluída. Retome a mesma proposta ou cancele a revisão pendente antes de editar.",
 REVISION_UNSUPPORTED:"Revisar itens fica disponível depois da atualização do app Entregas. Nada foi alterado neste pedido.",
 REVISION_UNAVAILABLE:"Não foi possível confirmar a conciliação. Tente novamente com a mesma proposta ou cancele a revisão pendente.",
 REVISION_CONFLICT:"Já existe uma alteração diferente com esta referência. Atualize o pedido.",
};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

export function AdminOrderRevision({order,disabled=false}:{order:Record<string,unknown>;disabled?:boolean}){
 const initial=revisionLines(order);
 const {products,addons}=useCatalog();
 const [additions,setAdditions]=useState<{id:string;quantity:number;observation:string;addonIds:string[]}[]>([]);
 const [candidate,setCandidate]=useState("");
 const [candidateAddons,setCandidateAddons]=useState<string[]>([]);
 const [quote,setQuote]=useState<{quote:string;changed:boolean;subtotal:number;fee:number;discount:number;total:number;items:{name:string;price:number;quantity:number}[]}|null>(null);
 const selectedProduct=products.find(p=>p.id===candidate);
 const eligible=selectedProduct?availableAddonsForProduct(selectedProduct,addons):[];
 const invalidate=()=>{setQuote(null);attempt.current=crypto.randomUUID();setFeedback("");setSuccess(false);};
 const [draft,setDraft]=useState<RevisionLine[]|null>(null);
 const [base,setBase]=useState("");
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [success,setSuccess]=useState(false);
 const attempt=useRef("");
 const locked=useRef(false);
 if(!initial&&!draft&&!feedback)return null;
 const items=Array.isArray(order.itens)?order.itens:[];
 const [unsupported,setUnsupported]=useState(false);
 const start=async()=>{
   if(!initial||locked.current)return;
   locked.current=true;setBusy(true);
   try{
    const user=auth.currentUser;
    const res=user?await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,capability:true}),signal:AbortSignal.timeout(6000)}):null;
    if(res&&(await res.json().catch(()=>null))?.supported===false){setUnsupported(true);setSuccess(false);setFeedback(errors.REVISION_UNSUPPORTED);return;}
   }catch{/* sem resposta: o servidor volta a conferir antes de gravar */}
   finally{locked.current=false;setBusy(false);}
   setBase(revisionFingerprint(order));setDraft(initial);setAdditions([]);setCandidate("");setCandidateAddons([]);setQuote(null);setFeedback("");setSuccess(false);attempt.current=crypto.randomUUID();
 };
 const edit=(index:number,patch:Partial<RevisionLine>)=>{
   if(busy)return;
   setDraft(previous=>previous?.map((row,i)=>i===index?{...row,...patch}:row)??null);
   invalidate();
 };
 let preview:ReturnType<typeof reviseExistingOrderLines>|null=null;
 let problem="";
 if(draft&&!additions.length){try{preview=reviseExistingOrderLines(order,base,draft);}catch(e){problem=errors[e instanceof Error?e.message:""]??"Revise os dados do pedido."}}
 const requestQuote=async()=>{
  if(!draft||locked.current||disabled)return;
  locked.current=true;setBusy(true);setQuote(null);setFeedback("");
  try{
   const user=auth.currentUser;if(!user)throw Error("AUTH_REQUIRED");
   const res=await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,base,attempt:attempt.current,lines:draft,additions,preview:true}),signal:AbortSignal.timeout(15000)});
   const payload=await res.json().catch(()=>null);
   if(!res.ok||payload?.ok!==true)throw Error(payload?.error??"REVISION_UNAVAILABLE");
   setQuote(payload);
  }catch(e){setFeedback(errors[e instanceof Error?e.message:""]??"Não foi possível consultar os valores. Tente novamente.")}
  finally{locked.current=false;setBusy(false);}
 };
 const [recoverable,setRecoverable]=useState(false);
 const [recoveryAttempt,setRecoveryAttempt]=useState<string|null>(null);
 const cancelPending=async()=>{
  if(locked.current||disabled)return;
  locked.current=true;setBusy(true);
  try{
   const user=auth.currentUser;if(!user)throw Error("AUTH_REQUIRED");
   const res=await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,attempt:recoveryAttempt??attempt.current,cancelPending:true}),signal:AbortSignal.timeout(15000)});
   const payload=await res.json().catch(()=>null);
   if(!res.ok||payload?.ok!==true)throw Error(payload?.error??"REVISION_UNAVAILABLE");
   setRecoverable(false);setRecoveryAttempt(null);setDraft(null);setQuote(null);setFeedback("Conciliação encerrada. Confira a versão atual do pedido; nenhuma revisão já contratada foi desfeita.");
  }catch(e){setFeedback(errors[e instanceof Error?e.message:""]??"Não foi possível cancelar a revisão pendente.");}
  finally{locked.current=false;setBusy(false);}
 };
 const save=async()=>{
  if(!draft||!quote?.changed||locked.current||disabled)return;
  locked.current=true;setBusy(true);setFeedback("");
  try{
   const user=auth.currentUser;if(!user)throw Error("AUTH_REQUIRED");
   const res=await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,base,attempt:attempt.current,lines:draft,additions,quote:quote.quote}),signal:AbortSignal.timeout(15000)});
   const payload=await res.json().catch(()=>null);
   if(!res.ok||payload?.ok!==true)throw Error(payload?.error??"REVISION_UNAVAILABLE");
   setRecoverable(false);setRecoveryAttempt(null);setDraft(null);setQuote(null);setSuccess(true);setFeedback("Pedido revisado. A cozinha recebe somente as alterações para conferência.");
  }catch(e){
   const code=e instanceof Error?e.message:"";
   if(["REVISION_PENDING","REVISION_UNAVAILABLE","REVISION_STALE","REVISION_CONFLICT"].includes(code)||!errors[code]){
    setRecoverable(true);
    const user=auth.currentUser;
    if(user)try{
     const response=await fetch("/api/admin/orders/revise",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({orderId:order.id,pendingStatus:true}),signal:AbortSignal.timeout(5000)});
     const recovery=await response.json();if(response.ok&&recovery?.ok===true){setRecoveryAttempt(typeof recovery.attempt==="string"?recovery.attempt:null);setRecoverable(Boolean(recovery.attempt));}
    }catch{/* an uncertain request retains the exact locally known attempt */}
   }
   if(e instanceof Error&&e.message==="REVISION_QUOTE_CHANGED")setQuote(null);setSuccess(false);setFeedback(errors[e instanceof Error?e.message:""]??"Não foi possível confirmar a revisão. Tente novamente sem alterar o formulário.")}
  finally{locked.current=false;setBusy(false);}
 };
 return <section className={styles.box} aria-label="Revisão comercial do pedido">
  {!draft?<button type="button" className={styles.open} disabled={disabled||busy||unsupported||!initial} onClick={()=>void start()}><PencilLine size={16}/> Revisar itens</button>:<>
   <div className={styles.heading}><strong>Revisar itens</strong><small>Preserve os itens já conferidos. Altere somente o necessário.</small></div>
   {draft.map((line,i)=>{const item=items[i]??{};const contents=contentsLine(item);const details=kitchenLines(item);return <div className={styles.line} key={i}>
    <div className={styles.row}><strong>{String(item.name??"Item")}</strong><DflQuantity value={<span aria-label="Quantidade">{line.quantity}</span>} less={{ label: "Remover uma unidade de "+String(item.name??"item"), disabled: busy||recoverable||line.quantity===0, onClick: () => edit(i,{quantity:line.quantity-1}) }} more={{ label: "Adicionar uma unidade de "+String(item.name??"item"), disabled: busy||recoverable||line.quantity>=99, onClick: () => edit(i,{quantity:line.quantity+1}) }} /></div>
    {contents&&<small>{contents}</small>}
    {details.map((entry)=><small key={entry}>{entry}</small>)}
    {line.quantity===0?<small>Item será removido.</small>:<label className={styles.note}>Observação<textarea disabled={busy||recoverable} maxLength={500} value={line.observation} onChange={e=>edit(i,{observation:e.target.value})} rows={2}/></label>}
   </div>;})}
   <div className={styles.line}>
    <AdminChoiceSelect label="Acrescentar produto" searchable disabled={busy||recoverable} value={candidate} onChange={value=>{setCandidate(value);setCandidateAddons([]);}} options={[{value:"",label:"Selecione do catálogo"},...products.filter(p=>p.disponivel!==false).map(p=>({value:p.id,label:`${p.name} · ${money(p.price)}`}))]}/>
    {selectedProduct&&eligible.length>0&&<details><summary>Adicionais do produto</summary>{eligible.map(a=><label key={a.id} className={styles.note}><span><input type="checkbox" disabled={busy||recoverable} checked={candidateAddons.includes(a.id)} onChange={e=>setCandidateAddons(old=>e.target.checked?[...old,a.id]:old.filter(id=>id!==a.id))}/> {a.name} · {money(a.price)}</span></label>)}</details>}
    <button type="button" className={styles.open} disabled={busy||recoverable||!selectedProduct||additions.length>=20} onClick={()=>{setAdditions(old=>[...old,{id:candidate,quantity:1,observation:"",addonIds:candidateAddons}]);setCandidate("");setCandidateAddons([]);invalidate();}}><Plus size={15}/> Adicionar ao pedido</button>
   </div>
   {additions.map((line,i)=><div className={styles.line} key={i}><div className={styles.row}><strong>{products.find(p=>p.id===line.id)?.name??"Produto"}</strong><DflQuantity value={<span>{line.quantity}</span>} less={{ label: "Diminuir quantidade", disabled: busy||recoverable, onClick: ()=>{setAdditions(old=>old.flatMap((x,j)=>j!==i?[x]:x.quantity>1?[{...x,quantity:x.quantity-1}]:[]));invalidate();} }} more={{ label: "Aumentar quantidade", disabled: busy||recoverable||line.quantity>=30, onClick: ()=>{setAdditions(old=>old.map((x,j)=>j===i?{...x,quantity:x.quantity+1}:x));invalidate();} }} /></div>
    <label className={styles.note}>Observação<textarea disabled={busy||recoverable} maxLength={300} value={line.observation} onChange={e=>{setAdditions(old=>old.map((x,j)=>j===i?{...x,observation:e.target.value}:x));invalidate();}} rows={2}/></label></div>)}
   {problem&&!quote?<p role="status" className={styles.warning}>{problem}</p>:null}
   {quote?<><div className={styles.total}><span>Subtotal</span><strong>{money(quote.subtotal)}</strong></div><div className={styles.total}><span>Entrega · benefício</span><strong>{money(quote.fee)} · −{money(quote.discount)}</strong></div><div className={styles.total}><span>Total confirmado para revisão</span><strong>{money(quote.total)}</strong></div></>:preview&&<div className={styles.total}><span>Estimativa</span><strong>{money(preview.total)}</strong></div>}
   <div className={styles.actions}><button type="button" disabled={busy||recoverable} onClick={()=>{setDraft(null);setFeedback("");setQuote(null);}}>Voltar</button>{quote?<button type="button" disabled={busy||disabled||!quote.changed} onClick={()=>void save()}>{busy?"Salvando…":"Confirmar revisão"}</button>:<button type="button" disabled={busy||disabled} onClick={()=>void requestQuote()}>{busy?"Conferindo…":"Conferir valores"}</button>}</div>
  </>}
  {recoverable&&<button type="button" className={styles.open} disabled={busy||disabled} onClick={()=>void cancelPending()}>Cancelar revisão ainda pendente</button>}
  {feedback&&<p role={success||unsupported?"status":"alert"} className={success?styles.success:styles.warning}>{feedback}</p>}
 </section>
}
