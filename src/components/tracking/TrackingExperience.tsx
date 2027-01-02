'use client';
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { storeMapsUrl } from "@/lib/storeProfile";
import { PublicRedelivery } from './PublicRedelivery';
import { scheduleHumanLabel } from '@/lib/orderScheduling';
import {CommunicationNotice} from '@/components/health/CommunicationNotice';
import { useEffect, useState, useCallback, useRef } from 'react';
import { CheckCircle2, Clock3, LockKeyhole, PackageCheck, RefreshCw, ShieldAlert, Truck, WifiOff, ChefHat, Bike, House, CalendarClock, ClipboardCheck, CircleAlert, XCircle, Route, ShoppingBag, Store, Navigation } from 'lucide-react';
import Link from 'next/link';
import { BrandOpening } from '@/components/ui/BrandOpening';
import { BrandMark } from '@/components/ui/BrandMark';
import styles from './TrackingExperience.module.css';
import {isLateSchedule,publicOrderPresentation} from '@/lib/publicOrderProjection';

type State = {contract:'dfl.tracking.public';version:1;order:{label:string;origin_label:string;fulfillment:'delivery'|'pickup';scheduled_for?:string};status:string;as_of:string;freshness:string;timeline:{id:string;kind:string;title:string;at:string}[];progress:null|{status:'verified';current_stop_number:number|null;planned_customer_stop_number:number|null;total_physical_stops:number;stops_ahead:number|null;is_next_stop:boolean};courier:{first_name:string}|null;terminal:boolean};
const humanTime=(v:string)=>{const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})};
// Never invent a commercial order number, leak a long technical ID, or truncate one.
// Short verified labels pass through unchanged; otherwise show a neutral label.
const friendlyOrderLabel=(label:string)=>/^#[A-Za-z0-9-]{1,12}$/.test(label)?`Pedido ${label}`:'Seu pedido';

/** R48: visual-only projection: never change a ledger event or infer a commercial status. */
const R48_STEPS=[
  {label:'Recebido',kinds:['received']},
  {label:'Aceito',kinds:['confirmed']},
  {label:'Em preparo',kinds:['preparing']},
  {label:'Pronto',kinds:['ready']},
  {label:'Saiu para entrega',kinds:['out_for_delivery','next_stop']},
  {label:'Entregue',kinds:['delivered']},
] as const;
const r48CurrentStep=(status:string):number=>{
  if(status==='delivered')return 5;
  if(status==='out_for_delivery'||status==='next_stop')return 4;
  if(status==='ready')return 3;
  if(status==='preparing')return 2;
  if(status==='confirmed')return 1;
  if(status==='received'||status==='scheduled')return 0;
  return -1; // assigned/cancelled/incident must not fabricate a kitchen step
};
const r48RouteStatus=(status:string)=>['out_for_delivery','next_stop','delivery_issue','assigned'].includes(status);
/** Two near-identical creation receipts: collapse in presentation only. */
const r48VisibleTimeline=(events:State['timeline']):State['timeline']=>{
  const received:number[]=[];
  return events.filter(e=>{
    if(e.kind!=='received')return true;
    const at=Date.parse(e.at);
    if(!Number.isFinite(at))return true;
    if(received.some(v=>Math.abs(v-at)<=120000))return false;
    received.push(at);
    return true;
  });
};

const eventIcons:Record<string,typeof CheckCircle2>={
  received:ShoppingBag,scheduled:CalendarClock,confirmed:ClipboardCheck,
  preparing:ChefHat,ready:PackageCheck,assigned:Route,
  out_for_delivery:Bike,reorganized:Route,next_stop:Bike,
  delivered:House,delivery_issue:CircleAlert,cancelled:XCircle,
};
/** R74 P1: visual labels only. No changes to tracking eligibility, tokens or events. */
type R74Origin = {key:'site'|'loja'|'ifood'|'food99'|'keeta'|'unknown';label:string;Icon:typeof ShoppingBag};
const r74Origin=(source:string):R74Origin=>{
  const v=source.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
  if(v==='ifood')return {key:'ifood',label:'iFood',Icon:ShoppingBag};
  if(v==='99food'||v==='99')return {key:'food99',label:'99Food',Icon:Bike};
  if(v==='keeta')return {key:'keeta',label:'Keeta',Icon:PackageCheck};
  if(v==='site'||v==='dfl_site')return {key:'site',label:'Site DFL',Icon:Store};
  if(v==='loja'||v==='manual'||v==='dfl')return {key:'loja',label:'Loja DFL',Icon:House};
  return {key:'unknown',label:'Pedido DFL',Icon:ShoppingBag};
};
export function TrackingExperience(){
  const storeProfile=useStoreProfile();
  const [state,setState]=useState<State|null>(null);
  const [phase,setPhase]=useState<'loading'|'ready'|'denied'|'expired'|'revoked'|'no-link'|'offline'|'logout-error'>('loading');
  const [busy,setBusy]=useState(false);
  // Com o pedido de nova tentativa na tela, ele é a ação principal; atualizar passa a ser secundária.
  const [asking,setAsking]=useState(false);
  const initializing = useRef(true);
  // A URL publica, sem token, nao e um erro de pedido nem uma sessao revogada.
  const noTokenAtEntry = useRef(false);
  const hasOpenedSession = useRef(false);
  const epoch = useRef(0);
  const closing = useRef(false);
  const closingRequest = useRef(false);
  // O link fica só na memória desta página, para renovar a sessão sem pedir outro quando o Entregas permitir.
  const linkToken = useRef('');
  const sessionKey = useRef('');
  const exchange=useCallback(async(token:string)=>{
    const result=await fetch('/acompanhar/api/session',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000),body:JSON.stringify({token})});
    if(result.ok){
      const body=await result.json().catch(()=>null);
      if(!/^[A-Za-z0-9_-]{22}$/.test(body?.sessionKey||''))return 'denied';
      sessionKey.current=body.sessionKey;
      window.history.replaceState({...window.history.state,dflTrackingSession:sessionKey.current},'',window.location.pathname+window.location.search);
      return 'ok';
    }
    if(result.status!==410)return result.status===503?'offline':'denied';
    const body=await result.json().catch(()=>null) as {reason?:string}|null;
    return body?.reason==='revoked'?'revoked':'expired';
  },[]);
  const statusRequest=useRef<AbortController|null>(null);
  const check=useCallback(async()=>{
    if(initializing.current || closing.current || statusRequest.current) return;
    const currentEpoch = ++epoch.current;
    if(document.visibilityState!=='visible'||!navigator.onLine){setState(null);setPhase('offline');return;}
    const controller=new AbortController();statusRequest.current=controller;const timeout=window.setTimeout(()=>controller.abort(),8000);
    try{
      let response=await fetch('/acompanhar/api/status',{headers:{'x-dfl-tracking-session':sessionKey.current},cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(currentEpoch !== epoch.current) return;
      if((response.status===401||response.status===404)&&linkToken.current&&!closing.current){
        const renewed=await exchange(linkToken.current);
        if(currentEpoch !== epoch.current) return;
        if(renewed==='ok'){response=await fetch('/acompanhar/api/status',{headers:{'x-dfl-tracking-session':sessionKey.current},cache:'no-store',credentials:'same-origin',signal:controller.signal});if(currentEpoch !== epoch.current) return;}
        else{if(renewed!=='offline')linkToken.current='';setState(null);setPhase(renewed);return;}
      }
      if(!response.ok){setState(null);setPhase(response.status===401||response.status===404?(noTokenAtEntry.current&&!hasOpenedSession.current?'no-link':'denied'):'offline');return;}
      const data: State = await response.json();
      if(currentEpoch !== epoch.current) return;
      if(data.contract!=='dfl.tracking.public'||data.version!==1){setState(null);setPhase('offline');return;}
      hasOpenedSession.current=true;
      setState(data);setPhase('ready');
    }catch{if(currentEpoch===epoch.current){setState(null);setPhase('offline')}}finally{window.clearTimeout(timeout);if(statusRequest.current===controller)statusRequest.current=null;}
  },[exchange]);
  useEffect(()=>{
    let cancelled=false;
    // Classify the entry URL before the async launch. R263 runs launch isolated.
    noTokenAtEntry.current = window.location.hash === '';
    const launch=async()=>{
      const token=window.location.hash.startsWith('#t=')?window.location.hash.slice(3):'';
      if(window.location.hash) window.history.replaceState(null,'',window.location.pathname+window.location.search);
      else sessionKey.current=window.history.state?.dflTrackingSession||'';
      if(token){
        // R71: server checks whether this one-time token already belongs to
        // the active, same-browser session; NEVER proactively revoke it.
        if(cancelled)return;
        if(!/^[A-Za-z0-9_-]{43}$/.test(token)){setPhase('denied');return;}
        try{
          const result=await exchange(token);
          if(result!=='ok'){if(!cancelled){setState(null);setPhase(result)}return;}
          linkToken.current=token;
        }catch{if(!cancelled){setState(null);setPhase('offline')}return;}
      }
      initializing.current=false;
      if(!cancelled)await check();
    };
    void launch();
    // Um link novo colado nesta mesma aba substitui o anterior: recomeça com o token dele.
    const replaced=()=>{if(window.location.hash.startsWith('#t='))window.location.reload()};
    window.addEventListener('hashchange',replaced);
    return()=>{cancelled=true;window.removeEventListener('hashchange',replaced)};
  },[check,exchange]);
  useEffect(()=>{
    const visible=()=>{if(closing.current)return;if(document.visibilityState==='visible')void check();else{epoch.current++;statusRequest.current?.abort();statusRequest.current=null;setState(null);setPhase('loading')}};
    const online=()=>{if(closing.current)return;if(!navigator.onLine){epoch.current++;statusRequest.current?.abort();statusRequest.current=null;setState(null);setPhase('offline');return;}void check()};
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)void check()},30000);
    document.addEventListener('visibilitychange',visible);window.addEventListener('online',online);window.addEventListener('offline',online);
    const pageshow=()=>{if(closing.current)return;epoch.current++;statusRequest.current?.abort();statusRequest.current=null;setState(null);setPhase('loading');void check()};
    window.addEventListener('pageshow',pageshow);
    return()=>{epoch.current++;statusRequest.current?.abort();statusRequest.current=null;window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',online);window.removeEventListener('offline',online);window.removeEventListener('pageshow',pageshow)};
  },[check]);
  const refresh=async()=>{if(busy)return;setBusy(true);await check();setBusy(false)};
  const close=async()=>{
    if(closingRequest.current)return;
    closingRequest.current=true;
    closing.current=true;
    linkToken.current='';
    epoch.current++;statusRequest.current?.abort();statusRequest.current=null;
    setState(null);setPhase('loading');
    try{
      const response=await fetch('/acompanhar/api/session/revoke',{
        method:'POST',headers:{'content-type':'application/json','x-dfl-tracking-session':sessionKey.current},body:'{}',
        credentials:'same-origin',cache:'no-store',
      });
      if(!response.ok)throw new Error('TRACKING_REVOKE_UNCONFIRMED');
      sessionKey.current='';
      window.history.replaceState({...window.history.state,dflTrackingSession:null},'',window.location.pathname+window.location.search);
      setPhase('denied');
    }catch{
      // Never assert a successful logout on network/HTTP failure.
      // Do not restore tracking data while the session may still be active.
      setPhase('logout-error');
    }finally{
      closingRequest.current=false;
    }
  };
  const stale=state?.freshness!=='fresh';
  const pickup=state?.order.fulfillment==='pickup';
  const stage=state?.status==='scheduled'&&isLateSchedule(state.order.scheduled_for)?'scheduled_late':state?.status??'unknown';
  const publicState=publicOrderPresentation(stage,pickup?'pickup':'delivery',!stale);
  const origin=state?r74Origin(state.order.origin_label):null;
  const OriginIcon=origin?.Icon;
  const r48Timeline=state?r48VisibleTimeline(state.timeline):[];
  const r48Active=state?r48CurrentStep(state.status):-1;
  const r48Observed=new Set((state?.timeline||[]).map(e=>e.kind));
  // Sem atualização recente nunca vira localização atual (prancha CX55): o último estado aparece como passado.
  const outdated=Boolean(state&&stale&&!state.terminal);
  const confirmedTitle=publicOrderPresentation(stage,pickup?'pickup':'delivery',true).title;
  const heroTitle=outdated?'Aguardando atualização':pickup&&state?.status==='ready'?'Prontinho para buscar!':state?.status==='delivered'&&!pickup?'Pedido entregue!':publicState.title;
  const barSteps=pickup?[0,1,2,3,5]:[0,1,2,3,4,5];
  return <div className={styles.page}><main className={styles.wrap}>
    <header className={styles.header}><span className={styles.brand}><BrandMark /><span>Da Família Lanches</span></span><span className={styles.private}><LockKeyhole size={14}/> Acesso protegido</span></header>
    <div className={styles.title}><h1>Seu pedido, passo a passo</h1></div>
    {phase==='ready'&&state?<>
      <section className={styles.hero} data-r74-origin={origin?.key} data-mood={outdated?'stale':state.status==='delivered'?'done':'live'} aria-live="polite">
        <div className={styles.orderIdentity}><span className={styles.label}>{friendlyOrderLabel(state.order.label)}</span><span className={styles.originBadge}>{OriginIcon&&<OriginIcon size={15} aria-hidden="true"/>}{origin?.label}</span></div>
        <div className={styles.heroTitle}><span className={styles.circle}>{(()=>{const Icon=outdated?WifiOff:eventIcons[state.status]||PackageCheck;return <Icon size={28}/>})()}</span><h2>{heroTitle}</h2></div>
        <p>{stale&&!r48RouteStatus(state.status)?'Aguardando uma nova atualização da loja. Confira as etapas confirmadas.':publicState.description}</p>
        {state.order.scheduled_for&&!state.terminal&&<p>Agendado para <strong>{scheduleHumanLabel(state.order.scheduled_for)}</strong></p>}
        {outdated&&<div className={styles.lastKnown}><span>Último estado confirmado</span><strong>{(()=>{const Icon=eventIcons[state.status]||PackageCheck;return <Icon size={20} aria-hidden="true"/>})()}{confirmedTitle}</strong><small>Última atualização: {humanTime(state.as_of)}</small></div>}
        {state.courier&&!state.terminal&&!pickup&&!stale&&<p className={styles.courier}>Entregador: {state.courier.first_name}</p>}
        {!outdated&&!state.terminal&&r48Active>=0&&<span className={styles.bar} aria-hidden="true">{barSteps.map(i=><i key={i} data-on={i<=r48Active}/>)}</span>}
        {pickup&&state.status==='ready'&&!outdated&&<a className={styles.directions} href={storeMapsUrl(storeProfile)} target="_blank" rel="noopener noreferrer"><Navigation size={17} aria-hidden="true"/> Como chegar</a>}
      </section>
      {state.status==='delivery_issue'&&<PublicRedelivery key={sessionKey.current} sessionKey={sessionKey.current} onVisible={setAsking}/>}
      {stale&&!outdated&&<div className={styles.warning}><Clock3 size={18}/>{r48RouteStatus(state.status)?'Informações da rota em atualização. A posição pode mudar.':'Última informação da loja ainda sem atualização recente.'}</div>}
      <section className={styles.journey} aria-label="Etapas do pedido">
        <div className={styles.journeyHeading}><h2>Etapas do pedido</h2></div>
        <ol className={styles.journeyGrid}>
          {R48_STEPS.map((step,i)=>{
            if(pickup&&i===4)return null;
            const observed=step.kinds.some(k=>r48Observed.has(k))||(i===5&&state.status==='delivered');
            const current=i===r48Active&&state.status!=='delivered';
            const mode=current?'current':observed?'done':'waiting';
            return <li key={step.label} data-step-state={mode} aria-current={current?'step':undefined}>
              <span className={styles.stageSymbol}>{mode==='done'?<CheckCircle2 size={18} aria-hidden="true"/>:(()=>{const Icon=eventIcons[step.kinds[0]]||PackageCheck;return <Icon size={18} aria-hidden="true"/>})()}</span>
              <strong>{pickup&&i===3?'Pronto para retirada':pickup&&i===5?'Retirado':step.label}</strong>
              <small>{current?(outdated?'Último confirmado':'Etapa atual'):mode==='done'?'Confirmado':state.terminal?'Sem registro':'Aguardando'}</small>
            </li>;
          })}
        </ol>
      </section>
      {!pickup&&state.progress&&state.status==='out_for_delivery'&&!stale&&Number.isInteger(state.progress.stops_ahead)&&<section className={styles.progress}><div><span className={styles.label}>Paradas antes da sua</span><strong>{state.progress.stops_ahead}</strong><small>{state.progress.is_next_stop?'Sua parada é a próxima pendente.':'Posição verificada pela operação, sujeita a alterações.'}</small></div><span className={styles.circle}><Truck size={22}/></span></section>}
      <CommunicationNotice context="tracking"/>
      <details className={styles.timeline}><summary><h2>Histórico confirmado</h2></summary><ol>{r48Timeline.map((item)=><li key={item.id} data-kind={item.kind} data-current={item.kind===state.status?'true':'false'}><span className={styles.dot}>{(()=>{const Icon=eventIcons[item.kind]||CheckCircle2;return <Icon size={16}/>})()}</span><div><strong>{pickup&&item.kind==='delivered'?'Pedido retirado':pickup&&item.kind==='ready'?'Pronto para retirada':item.title}</strong><time dateTime={item.at}>{humanTime(item.at)}</time></div></li>)}</ol>{!state.timeline.length&&<p>Aguardando o primeiro acontecimento confirmado.</p>}</details>
      <div className={styles.footline}><Clock3 size={15}/> Última atualização confirmada: {humanTime(state.as_of)}</div>
      <div className={styles.actions}><button className={asking?styles.quiet:undefined} onClick={()=>void refresh()} disabled={busy}><RefreshCw size={17}/>{busy?'Atualizando…':'Atualizar acompanhamento'}</button><button onClick={()=>void close()} className={styles.secondary}>Encerrar acesso</button></div>
    </>:<section className={styles.empty} aria-live="polite">{phase==='loading'?<BrandOpening label="Conectando com segurança" size={112}/>:<span className={styles.circle}>{phase==='offline'?<WifiOff size={25}/>:phase==='denied'||phase==='expired'||phase==='revoked'?<ShieldAlert size={25}/>:phase==='no-link'?<LockKeyhole size={25}/>:<Clock3 size={25}/>}</span>}<h2>{phase==='loading'?'Conectando com segurança…':phase==='denied'?'Link inválido ou acesso encerrado':phase==='expired'?'Este link venceu':phase==='revoked'?'Este link foi desativado':phase==='no-link'?'Como acompanhar seu pedido':phase==='logout-error'?'Encerramento não confirmado':'Acompanhamento indisponível'}</h2><p>{phase==='loading'?'Conferindo sua sessão.':phase==='denied'?'Abra de novo o link que você recebeu. Se não funcionar, peça um novo à loja.':phase==='expired'||phase==='revoked'?'Peça um novo link à loja. Isso não muda nada no seu pedido.':phase==='no-link'?'Para acompanhar, abra o link completo recebido pelo WhatsApp. Se ainda não recebeu, consulte Meus pedidos pelo cardápio.':phase==='logout-error'?'Não foi possível confirmar o encerramento. Seus dados estão ocultos; tente novamente quando a conexão voltar.':'Não foi possível atualizar agora. Sua compra não foi alterada.'}</p>{phase==='no-link'&&<button onClick={()=>window.location.assign('/')}><ShoppingBag size={17}/>Ver cardápio e pedidos</button>}{phase!=='loading'&&phase!=='no-link'&&phase!=='expired'&&phase!=='revoked'&&<button onClick={()=>void (phase==='logout-error'?close():refresh())} disabled={busy||closingRequest.current}><RefreshCw size={17}/>{busy?'Tentando…':phase==='logout-error'?'Tentar encerrar novamente':'Tentar novamente'}</button>}</section>}
    <footer className={styles.footer}>Seu acompanhamento é privado. Não compartilhe o link de acesso. <Link href="/">Voltar ao cardápio</Link></footer>
  </main></div>;
}
