require("./lib/feature-source.cjs");
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const read=p=>fs.readFileSync(p,"utf8");
function load(p,modules){const mod={exports:{}};const js=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInNewContext(js,{module:mod,exports:mod.exports,require:id=>{assert.ok(id in modules,id);return modules[id]},Date,console,Buffer,process:{env:{DFL_MEDIA_RETIREMENT_ENABLED:"true"}},...(modules.window?{window:modules.window}:{})});return mod.exports;}
(async()=>{
 let fromCache=true,pending=false,fail=false,calls=0;
 const firestore={doc:(_db,...path)=>path.join("/"),getDoc:async(path)=>{calls++;if(fail)throw Error("OFFLINE");return{metadata:{fromCache,hasPendingWrites:pending},exists:()=>true,data:()=>path==="settings/commercial"?{freeDeliveryEnabled:true,globalMinimum:70}:{defaultFee:7}}}};
 const modules={"firebase/firestore":firestore,"@/lib/firebase":{db:{}}};
 modules["@/lib/one/deliveryBenefit"]=load("src/lib/one/deliveryBenefit.ts",{}); // commercialSettings consome o contrato único de benefício de entrega (módulo real, sem dublê)
 const commercial=load("src/lib/commercialSettings.ts",modules),rates=load("src/lib/deliveryRates.ts",modules);
 await assert.rejects(()=>commercial.getCommercialSettings(),/NOT_CONFIRMED/);
 await assert.rejects(()=>rates.getDefaultDeliveryFee(true),/NOT_CONFIRMED/);
 fromCache=false;pending=true;
 await assert.rejects(()=>commercial.getCommercialSettings(),/NOT_CONFIRMED/);
 await assert.rejects(()=>rates.getDefaultDeliveryFee(true),/NOT_CONFIRMED/);
 pending=false;
 const confirmed=await commercial.getCommercialSettings();
 assert.equal(commercial.freeDeliveryThreshold(confirmed,"Bairro"),70);
 const count=calls;assert.equal((await commercial.getCommercialSettings()).globalMinimum,70);assert.equal(calls,count);
 assert.equal(await rates.getDefaultDeliveryFee(true),7);
 fail=true;await assert.rejects(()=>rates.getDefaultDeliveryFee(true),/OFFLINE/);assert.equal(await rates.getDefaultDeliveryFee(),6);
 const checkout=read("src/components/ui/CheckoutModal.tsx"),cart=read("src/components/ui/CartModal.tsx"),header=read("src/components/layout/Header.tsx"),orders=read("src/components/ui/OrdersModal.tsx");
 assert.match(checkout,/projectDeliveryBenefit\(commercialSettings,subtotal,\{mode:deliveryMode,district:bairro,quoteConfirmed/); // benefício vem do contrato único, sempre amarrado ao bairro confirmado
 assert.match(checkout,/confirmedFeeDistrict===normalizeDistrict\(bairro\)/);
 assert.match(checkout,/if \(!freightConfirmed\)/);
 assert.match(checkout,/freightConfirmed\?money\(total\):"A confirmar"/);
 assert.match(cart,/useState<CommercialSettings\|null>\(null\)/);
 assert.match(header,/operationPending=shopStatus\.confirmed===false/);
 assert.match(orders,/publicOrderSummary/);assert.match(orders,/clean\(order\.observacao\)/);
 const privacy=read("src/components/ui/PrivacyBanner.tsx");assert.match(privacy,/!visible\|\|activeModal\|\|menuOpen\|\|assistOpen/);
 const store=load("src/lib/storeSchedule.ts",{}),now=Date.parse("2026-12-10T22:00:00Z");
 const notice={kind:"last_route",startsAt:now,expiresAt:now+15*60000};
 const open={confirmed:true,isOpen:true,mode:"auto",operationalNotice:notice};
 assert.equal(store.resolveOperationalNotice(open,now).kind,"last_route");
 assert.equal(store.resolveOperationalNotice(open,notice.expiresAt),null);
 assert.equal(store.resolveOperationalNotice({...open,confirmed:false},now),null);
 assert.equal(store.resolveOperationalNotice({...open,mode:"platforms_pickup_only"},now),null);
 assert.equal(store.resolveOperationalNotice({...open,mode:"force_closed",isOpen:false},now),null);
 assert.equal(store.resolveOperationalNotice({...open,isOpen:false,nextOpenLabel:"quinta-feira às 18:00"},now).kind,"return");
 assert.equal(store.normalizeOperationalNotice({...notice,expiresAt:now+16*60000}),null);
 assert.equal(store.normalizeOperationalNotice({...notice,kind:"unknown"}),null);
 assert.equal(store.resolveOperationalNotice({...open,operationalNotice:{...notice,kind:"extended"}},now).kind,"extended");
 assert.equal(store.resolveOperationalNotice({...open,operationalNotice:{...notice,kind:"reduced"}},now).kind,"reduced");
 assert.equal(store.resolveOperationalNotice({...open,operationalNotice:{...notice,kind:"pickup"}},now).kind,"pickup");
 assert.equal(store.resolveOperationalNotice({...open,operationalNotice:{...notice,startsAt:now+1000}},now),null);
 const base=store.normalizeStoreSettings({mode:"auto"}),sundayAfter= new Date("2026-12-07T02:30:00Z");
 const next=store.evaluateStoreStatus(base,sundayAfter);
 assert.equal(next.nextOpenLabel,"quinta às 18:00");
 const exception=store.normalizeStoreSettings({...base,exceptions:[{date:"2026-12-07",closed:false,open:"18:00",close:"22:00"}]});
 assert.equal(store.evaluateStoreStatus(exception,sundayAfter).nextOpenLabel,"amanhã às 18:00");
 // Real agenda precedence, allowed editorial overrides, expiry, and commit-time eligibility.
 const editorial={kind:"last_route",startsAt:now,expiresAt:now+600000,mode:"auto",title:"Janela final de entregas confirmada",support:"Aqui o sabor é de casa.",image:"/img/campaign/neutral.webp",neutralImageApproved:true};
 const edited=store.resolveOperationalNotice({...open,operationalNotice:editorial},now);
 assert.equal(edited.title,editorial.title);assert.equal(edited.image,editorial.image);assert.match(edited.description,/confirmou/);
 const unsafe=store.resolveOperationalNotice({...open,operationalNotice:{...editorial,title:"Entrega grátis em 5 minutos",support:"Entrega garantida",neutralImageApproved:false}},now);
 assert.equal(unsafe.title,"Última rota de entregas");assert.equal(unsafe.support,undefined);assert.equal(unsafe.image,undefined);
 assert.equal(store.resolveOperationalNotice({...open,mode:"force_open",operationalNotice:editorial},now),null);
 const closedException=store.normalizeStoreSettings({...base,exceptions:[{date:"2026-12-10",closed:true},{date:"2026-12-11",closed:false,open:"17:30",close:"23:00"}]});
 const closedStatus=store.evaluateStoreStatus(closedException,new Date(now));
 assert.equal(store.resolveOperationalNotice({...closedStatus,confirmed:true,operationalNotice:editorial},now).kind,"return");
 assert.match(store.resolveOperationalNotice({...closedStatus,confirmed:true,operationalNotice:editorial},now).description,/amanhã às 17:30/);
 assert.equal(store.prepareOperationalNotice(closedException,{kind:"last_route",minutes:15},now),null);
 assert.equal(store.prepareOperationalNotice(closedException,{kind:"return",minutes:15,title:"Nosso próximo expediente"},now).title,"Nosso próximo expediente");
 assert.equal(store.prepareOperationalNotice(base,{kind:"last_route",minutes:16},now),null);
 assert.equal(store.prepareOperationalNotice(base,{kind:"neutral",minutes:15},now).kind,"neutral");
 const later=Date.parse("2026-12-11T02:50:00Z");
 assert.equal(store.resolveOperationalNotice({...open,publicSchedule:{schedule:base.schedule,exceptions:base.exceptions,timezone:base.timezone},operationalNotice:{kind:"last_route",startsAt:later-60000,expiresAt:later+600000}},later).kind,"return");
 const blockedDates=Array.from({length:14},(_,i)=>{const d=new Date("2026-12-10T12:00:00Z");d.setUTCDate(d.getUTCDate()+i);return {date:d.toISOString().slice(0,10),closed:true}});
 const extendedClosure=store.evaluateStoreStatus(store.normalizeStoreSettings({...base,exceptions:blockedDates}),new Date(now));assert.match(extendedClosure.nextOpenLabel,/\d{2}\/\d{2}/);
 assert.match(read("src/components/admin/StoreOperationAdmin.tsx"),/await runTransaction\(db,async tx/);assert.match(read("src/app/api/admin/media/route.ts"),/operationalImage/);
 assert.match(read("src/components/layout/Footer.tsx"),/link\("instagram", /);assert.match(read("src/lib/officialChannels.ts"),/url: BUSINESS_CONTACT\.instagramUrl/);assert.match(read("src/components/ui/OperationalNoticeArt.tsx"),/if\(step>=candidates.length\)return null/);
 const customerHook=read("src/hooks/useCustomerOrders.ts");assert.match(customerHook,/activeStale:true/);assert.match(customerHook,/preserveCursor/);assert.match(customerHook,/current\.generation\+\+/);
 assert.match(orders,/Última posição registrada/);assert.match(customerHook,/page.some\(/);assert.match(customerHook,/historyRefreshPending/);
 const lockModule=load("src/lib/commerceScrollLock.ts",{});const doc={body:{style:{overflow:"auto"}}};
 const first=lockModule.acquireCommerceScrollLock(doc),second=lockModule.acquireCommerceScrollLock(doc);
 assert.equal(first.isTop(),false);assert.equal(second.isTop(),true);assert.equal(doc.body.style.overflow,"hidden");
 assert.equal(first.release(),false);assert.equal(doc.body.style.overflow,"hidden");assert.equal(second.release(),true);assert.equal(doc.body.style.overflow,"auto");assert.equal(second.release(),false);
 const a=lockModule.acquireCommerceScrollLock(doc),b=lockModule.acquireCommerceScrollLock(doc);assert.equal(b.release(),false);assert.equal(a.isTop(),true);assert.equal(a.release(),true);
 const storeUI=load("src/store/ui.ts",{zustand:{create:factory=>{let state;const get=()=>state;const set=update=>{state={...state,...(typeof update==="function"?update(state):update)}};state=factory(set,get);return {getState:get}}}});
 const ui=storeUI.useUIStore.getState;
 ui().openModal("menu");assert.equal(ui().openAssist(),true);assert.equal(ui().activeModal,null);assert.equal(ui().assistOpen,true);
 ui().openModal("checkout");assert.equal(ui().assistOpen,false);assert.equal(ui().openAssist(),false);assert.equal(ui().activeModal,"checkout");
 ui().closeModal();assert.equal(ui().openAssist(),true);ui().closeAssist();assert.equal(ui().assistOpen,false);
 const home=read("src/app/HomeView.tsx");assert.doesNotMatch(home,/className=\{styles\.cardActionArea\}/);assert.match(home,/<a href=\{productHref\(product\)\} className=\{styles\.addButton\}/);
 const contract=load("src/lib/integration/commercialCommandCandidate.ts",{});
 const raw={commandId:"cmd_1",orderId:"site_123",deliveryId:"site-order-v1__site_123",expectedCommercialVersion:12,operations:[{field:"delivery.address.complement",op:"replace",value:"Fundos"},{field:"customerNote",op:"clear"}],actor:{id:"operator_1",role:"authorized"},reason:"customer-request",correlationId:"corr_1"};
 const parsed=contract.parseCommercialCommandCandidate(raw);
 const context={orderId:raw.orderId,deliveryId:raw.deliveryId,commercialVersion:12,authorizedActor:raw.actor,allowedFields:new Set(["delivery.address.complement","customerNote"]),terminal:false,paymentConfirmed:false,logisticsLocked:false};
 const result=contract.inspectCommercialCommandCandidate(parsed,context);
 assert.equal(result.kind,"requires_authoritative_validation");assert.equal(result.nextVersion,13);
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,commercialVersion:13}).kind,"version_conflict");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,commercialVersion:13,previousReceipt:{fingerprint:result.fingerprint,version:13}}).kind,"replay");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,previousReceipt:{fingerprint:"different",version:13}}).kind,"idempotency_conflict");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,deliveryId:"other"}).kind,"denied");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,terminal:true}).kind,"denied");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,logisticsLocked:true}).kind,"locked");
 assert.equal(contract.inspectCommercialCommandCandidate(parsed,{...context,allowedFields:new Set()}).kind,"denied");
 assert.equal(contract.canonicalCommercialCommand(contract.parseCommercialCommandCandidate({...raw,operations:[...raw.operations].reverse()})),result.fingerprint);
 for(const operations of [[{field:"payment.paid",op:"replace",value:false}],[{field:"internalNote",op:"replace",value:"private"}],[{field:"customer.name",op:"clear"}],[{field:"customerNote",op:"replace",value:""}],[{field:"customerNote",op:"clear",value:null}],[raw.operations[0],raw.operations[0]]])assert.throws(()=>contract.parseCommercialCommandCandidate({...raw,operations}));
 const financial=contract.parseCommercialCommandCandidate({...raw,operations:[{field:"payment.method",op:"replace",value:"pix"}]});
 assert.equal(contract.inspectCommercialCommandCandidate(financial,{...context,paymentConfirmed:true,allowedFields:new Set(["payment.method"])}).kind,"locked");
 for(const [previous,incoming,expected] of [[12,11,"already_applied"],[12,12,"already_applied"],[12,13,"apply_explicit_patch"],[12,15,"reconcile_snapshot"]])assert.equal(contract.inspectCommercialProjectionCandidate(previous,incoming,true),expected);
 assert.equal(contract.inspectCommercialProjectionCandidate(12,13,false),"denied");
 const evidence={expectedVersion:13,identityMatches:true,siteVersion:13,outboxVersion:13,acceptedVersion:13};
 assert.equal(contract.commercialSyncStageCandidate(evidence),"receiver_accepted");assert.equal(contract.commercialSyncStageCandidate({...evidence,projectedVersion:13}),"projection_confirmed");assert.equal(contract.commercialSyncStageCandidate({...evidence,projectedVersion:12}),"receiver_accepted");
 const cartMarkup=read("src/components/ui/CartModal.tsx");assert.ok(cartMarkup.indexOf('className={styles.summary}')<cartMarkup.indexOf('className={styles.loginCard}'));
 assert.match(cartMarkup,/<CartToast placement="cart"\/>/);
 const storage=new Map(),localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
 const draftModule=load("src/lib/checkoutDraft.ts",{window:{localStorage}});
 const guestDraft={step:1,deliveryMode:"pickup",customerName:"Guest",userPhone:"34999999999",cep:"",rua:"",bairro:"",numero:"",complemento:"",referencia:"",method:"pix",troco:"",orderObservation:"",couponCode:"",scheduledFor:""};
 draftModule.saveCheckoutDraft(null,guestDraft);
 assert.equal(draftModule.migrateGuestCheckoutDraft("accountA"),"not_authorized");assert.equal(draftModule.readCheckoutDraft("accountA"),null);assert.equal(draftModule.readCheckoutDraft(null).customerName,"Guest");
 draftModule.saveCheckoutDraft("accountA",{...guestDraft,customerName:"Account A"});
 assert.equal(draftModule.migrateGuestCheckoutDraft("accountA",true),"conflict");assert.equal(draftModule.readCheckoutDraft(null).customerName,"Guest");assert.equal(draftModule.readCheckoutDraft("accountA").customerName,"Account A");
 assert.equal(draftModule.migrateGuestCheckoutDraft("accountB",true),"imported");assert.equal(draftModule.readCheckoutDraft("accountB").customerName,"Guest");assert.equal(draftModule.readCheckoutDraft(null),null);
 assert.equal(draftModule.migrateGuestCheckoutDraft("accountB",true),"unavailable");
 assert.match(checkout,/CheckoutScoped key=/);assert.match(checkout,/migrateGuestCheckoutDraft\(currentUser.uid,true\)/);assert.doesNotMatch(checkout,/clearCheckoutDraft\(currentUser.uid\);\s*clearCheckoutDraft\(null\)/);
 assert.match(read("src/lib/orderRepository.ts"),/\(user\?\.uid\?\?null\)!==input.userId/);
 const project=load("src/lib/publicOrderProjection.ts",{});
 assert.equal(project.sitePublicStage("Pendente",true),"confirmed");assert.equal(project.sitePublicStage("Agendado",true),"scheduled_accepted");
 assert.equal(project.publicOrderPresentation("delivered","pickup").title,"Pedido retirado");
 assert.equal(project.publicOrderPresentation("ready","pickup").title,"Pronto para retirada");
 assert.equal(project.publicOrderPresentation("next_stop","delivery",false).routeVisible,false);
 assert.equal(project.publicOrderPresentation("next_stop","pickup",true).routeVisible,false);
 assert.equal(project.isPublicRouteFresh(now-300000,false,now),true);assert.equal(project.isPublicRouteFresh(now-300001,false,now),false);assert.equal(project.isPublicRouteFresh(now+1,false,now),false);assert.equal(project.isPublicRouteFresh(now,true,now),false);
 const activeBanner=read("src/components/ui/ActiveOrderBanner.tsx");assert.doesNotMatch(activeBanner,/statusProgress/);assert.match(activeBanner,/isPublicRouteFresh/);
 const trackingUI=read("src/components/tracking/TrackingExperience.tsx");assert.match(trackingUI,/publicOrderPresentation/);assert.match(trackingUI,/pickup&&i===4/);
 const delivery=load("src/lib/deliveryTracking.ts",{"@/lib/redelivery":load("src/lib/redelivery.ts",{}),"@/lib/orderUtils":{normalizarStatus:s=>s||"Pendente"}});
 assert.equal(delivery.deliveryTrackingPresentation({status:"Saiu para Entrega",deliveryTrackingEvent:"delivery.failed",deliveryFailedReason:"INTERNAL_NOTE_NOT_PUBLIC"}).description,"Não conseguimos concluir a entrega. Fale com a loja para combinar uma nova tentativa; nada muda sem a confirmação dela.");
 assert.equal(delivery.paymentGuidance({metodoPagamento:"INTERNAL_PAYMENT"}),null);
 // Run the real Admin campaign route against an isolated transactional store.
 {
 const visual=load("src/lib/visualCampaigns.ts",{});
 const revisionPolicy=load("src/lib/campaignRevision.ts",{"@/lib/visualCampaigns":visual});
 const crypto=require("node:crypto"),dbData=new Map(),historyKey=revisionPolicy.CAMPAIGN_HISTORY_DOC,settingsKey="settings/visualCampaigns";
 let writes=0,retireCalls=0,cacheFailure=false,transactionFailure=false;
 const snapshot=key=>({exists:dbData.has(key),data:()=>dbData.has(key)?JSON.parse(JSON.stringify(dbData.get(key))):undefined});
 const adminDb={doc:key=>({key,get:async()=>snapshot(key)}),runTransaction:async work=>{const staged=[];let queued=0;const tx={get:async ref=>snapshot(ref.key),set:(ref,value,options)=>staged.push([ref.key,value,options]),queue:()=>queued++};const result=await work(tx);if(transactionFailure)throw Error("OFFLINE");for(const [key,value,options] of staged){dbData.set(key,JSON.parse(JSON.stringify(options?.merge?{...dbData.get(key),...value}:value)));writes++;}retireCalls+=queued;return result}};
 const route=load("src/app/api/admin/visual-campaigns/route.ts",{
 "next/server":{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200,headers:opts.headers})}},
 "node:crypto":crypto,"next/cache":{revalidateTag:()=>{if(cacheFailure)throw Error("CACHE_OFFLINE")}},"@/lib/server/edgeCache":{EDGE_TAGS:{catalog:"dfl-catalog",campaigns:"dfl-visual-campaigns"},purgeEdge:async()=>!cacheFailure},
 "firebase-admin/firestore":{FieldValue:{serverTimestamp:()=>1}},
 "@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async token=>({uid:"operator",email:token==="admin"?"admin@example.invalid":"other@example.invalid"})}},
 "@/lib/integration/server/admin":{adminDb},"@/lib/adminAuthorization":{isAdminEmail:email=>email==="admin@example.invalid"},"@/lib/integration/server/adminReader":{isAdminReader:async claims=>claims.email==="admin@example.invalid"},
 "@/lib/visualCampaigns":visual,"@/lib/campaignRevision":revisionPolicy,
 "@/lib/campaignMediaCheck":{unavailableCampaignMedia:async()=>null},
 "@/lib/mediaRetirement":{campaignRetirement:()=>[]},
 "@/lib/integration/server/mediaRetirementQueue":{queueMediaRetirement:(_db,tx)=>tx.queue()}
 });
 const req=(body,token="admin")=>({headers:{get:key=>key==="authorization"?"Bearer "+token:null},text:async()=>JSON.stringify(body)});
 const boot=await route.GET(req({}));assert.equal(boot.status,200);assert.equal(boot.body.previous,null);
 const baseItems=boot.body.items,changed=baseItems.map((item,i)=>i===0?{...item,headline:"Revisão sintética"}:item);
 const denied=await route.POST(req({items:changed,expectedRevision:boot.body.revision},"other"));assert.equal(denied.status,401);assert.equal(writes,0);
 const first=await route.POST(req({items:changed,expectedRevision:boot.body.revision}));assert.equal(first.status,200);assert.equal(writes,2);assert.equal(first.body.previous[0].headline,baseItems[0].headline);
 const same=await route.POST(req({items:changed,expectedRevision:boot.body.revision}));assert.equal(same.status,200);assert.equal(same.body.revision,first.body.revision);assert.equal(writes,2);
 const stale=await route.POST(req({items:baseItems,expectedRevision:boot.body.revision}));assert.equal(stale.status,409);assert.equal(writes,2);
 const legacy=await route.POST(req({items:baseItems}));assert.equal(legacy.status,409);assert.equal(writes,2);
 transactionFailure=true;const failed=await route.POST(req({items:baseItems,expectedRevision:first.body.revision}));assert.equal(failed.status,500);assert.equal(writes,2);transactionFailure=false;
 cacheFailure=true;const restored=await route.POST(req({items:baseItems,expectedRevision:first.body.revision}));assert.equal(restored.status,200);assert.equal(restored.body.cacheInvalidated,false);assert.notEqual(restored.body.revision,boot.body.revision);assert.equal(writes,4);assert.equal(retireCalls,1);
 const reread=await route.GET(req({}));assert.equal(reread.body.revision,restored.body.revision);assert.equal(reread.body.items[0].headline,baseItems[0].headline);assert.equal(reread.body.previous[0].headline,"Revisão sintética");
 const oversized=await route.POST(req({items:[],unused:"x".repeat(85001)}));assert.equal(oversized.status,413);assert.equal(writes,4);
 }
 console.log("Guardian XXXVIII public confidence: remote-only fee, recovery, neutral status, public summary and unobstructed privacy PASS");
})().catch(error=>{console.error(error);process.exitCode=1});