/** Recovery requires a freshly authorized revision and real persisted stage evidence.
 * It does not authorize replay; the semantic fence decides at send time.
 */
export function botRecoveryValid(value:Record<string,unknown>,now=Date.now()):boolean{
 const p=value.payload as Record<string,unknown>|null;
 if(value.source!=='manual'||!p||typeof p!=='object'||Array.isArray(p)||p.bot_recovery_v1!==true||p.manual_messaging_opt_in_v1!==true||p.notify_whatsapp!==true)return false;
 const type=String(value.event_type||''),id=String(p.delivery_id||''),key=String(p.recovery_key||''),revision=String(p.manual_contact_revision||'');
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(id)||value.order_id!=='entregas:'+id||!/^bot-v1-[A-Za-z0-9_-]{16,100}$/.test(revision)||! /^[a-f0-9]{64}$/.test(key))return false;
 if((value.event_id||value.source_event_id)!=='bot-recovery-v1__'+type+'__'+id+'__'+key)return false;
 if(!['loja','manual','ifood','food99','keeta'].includes(String(p.origin)))return false;
 const stage=Date.parse(String(p.stage_occurred_at||'')),request=Date.parse(String(p.recovery_requested_at||''));
 if(!Number.isFinite(stage)||!Number.isFinite(request)||stage>request+30000||request>now+30000||now-request>20*60000)return false;
 const localDay=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
 if(localDay(stage)!==localDay(request))return false;
 const mode=String(p.fulfillment_mode||'');
 if(mode==='external_delivery'&&(!['ifood','food99','keeta'].includes(String(p.origin))||!['order.production','order.ready'].includes(type)))return false;
 if(mode==='pickup'&&!['order.created','order.production','order.ready','order.pickup_completed'].includes(type))return false;
 if(mode==='delivery'&&(p.logistics_provider!=='dfl'||!['order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.completed'].includes(type)))return false;
 if(!['pickup','delivery','external_delivery'].includes(mode))return false;
 if((type==='delivery.completed'||type==='order.pickup_completed')!==(p.completed===true))return false;
 if(type==='delivery.next_stop'&&(p.previous_stop_completed!==true||p.previous_stop_completed_at!==p.stage_occurred_at))return false;
 return true;
}
export function botRecoveryGate(p:Record<string,unknown>,type:string,get:(name:string)=>string|undefined,layer:'site'|'ingest'|'worker'):boolean{
 if(get('DFL_BOT_RECOVERY_ENABLED')!=='true'||get('DFL_MANUAL_MESSAGING_KILL_SWITCH')!=='false')return false;
 const mode=p.fulfillment_mode;
 if(mode==='external_delivery'&&get('DFL_BOT_MARKETPLACE_KITCHEN_ENABLED')!=='true')return false;
 const suffix=layer==='site'?'':layer==='ingest'?'_INGEST':'_WORKER';
 if(mode==='pickup'){
  if(get('DFL_MANUAL_PICKUP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_PICKUP'+suffix+'_KILL_SWITCH')!=='false')return false;
  if(p.origin!=='loja'&&p.origin!=='manual'&&get('DFL_MANUAL_MARKETPLACE_PICKUP_ENABLED')!=='true')return false;
 }
 if(type==='delivery.next_stop'&&(get('DFL_MANUAL_NEXT_STOP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_NEXT_STOP'+suffix+'_KILL_SWITCH')!=='false'))return false;
 if((type==='order.production'||type==='order.ready')&&mode!=='pickup'&&layer!=='ingest'&&
    (get('DFL_R76_KITCHEN'+suffix+'_ENABLED')!=='true'||get('DFL_R76_KITCHEN'+suffix+'_KILL_SWITCH')!=='false'))return false;
 return true;
}
