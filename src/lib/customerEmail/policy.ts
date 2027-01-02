import { managedMediaKey } from "../mediaReference";
export const DAY=86400000;
export const EMAIL_SENDER="pedidos@dafamilialanches.com.br";
export const EMAIL_REPLY_TO="contato@dafamilialanches.com.br";
export const emailAddress=(v:unknown)=>typeof v==="string"&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?v.toLowerCase().trim():"";
export function orderMailEnabled(env:Record<string,string|undefined>){
 return env.VERCEL_ENV==="production"&&env.DFL_CUSTOMER_EMAIL_ENABLED==="true"&&env.DFL_RESEND_TRACKING_DISABLED_VERIFIED==="true"&&Boolean(env.DFL_RESEND_API_KEY?.trim());
}
export function retentionConfig(env:Record<string,string|undefined>){
 const type=env.DFL_RETENTION_DISCOUNT_PERCENT!==undefined?"percent":"fixed";
 const value=Number(type==="percent"?env.DFL_RETENTION_DISCOUNT_PERCENT:env.DFL_RETENTION_DISCOUNT_BRL),minimum=Number(env.DFL_RETENTION_MIN_ORDER_BRL);
 const days=env.DFL_RETENTION_INACTIVE_DAYS==="15"?15:30;
 return orderMailEnabled(env)&&env.DFL_RETENTION_ENABLED==="true"&&Boolean(env.DFL_EMAIL_UNSUBSCRIBE_SECRET&&env.DFL_EMAIL_UNSUBSCRIBE_SECRET.length>=32)&&Number.isFinite(value)&&value>0&&Number.isFinite(minimum)&&minimum>=0&&(type==="percent"?value<=50:minimum>=value&&value<=50)?{type,value,minimum,days}:null;
}
export function retentionEligible(data:Record<string,unknown>,now:number,days:number){
 return data.optIn===true&&Boolean(emailAddress(data.email))&&typeof data.lastOrderAt==="number"&&data.lastOrderAt>0&&now-data.lastOrderAt>=days*DAY&&typeof data.nextEligibleAt==="number"&&data.nextEligibleAt<=now&&(!data.lastReservedAt||(typeof data.lastReservedAt==="number"&&now-data.lastReservedAt>=30*DAY));
}
export function escapeHtml(x:unknown){return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]||c));}
const money=(x:number)=>x.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const origin="https://dafamilialanches.com.br";
const esc=escapeHtml;
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const text=(v:unknown,max=150)=>typeof v==="string"?v.trim().slice(0,max):"";
const amount=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1000000?v:null;
const paragraph=(s:string)=>'<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#eeeae0">'+esc(s)+'</p>';
// Public immutable media only. Never fetch, attach, sign or personalize an image URL.
// The order already contains the server-authoritative catalog snapshot; no extra reads.
export function orderEmailImage(v:unknown){
 if(typeof v!=="string"||v.length>500)return "";
 const key=managedMediaKey(v);
 if(key&&/^(catalog|produtos|combos)\//.test(key))return origin+"/api/public/media/"+key;
 if(/^\/img\/(?:[a-zA-Z0-9_-]+\/){0,2}[a-zA-Z0-9_-]+\.(?:webp|png|jpg|jpeg)$/i.test(v)&&!/^\/img\/campaign\//i.test(v))return origin+v;
 return "";
}
const statusLabel=(order:Record<string,unknown>)=>{
 const status=text(order.status,80);
 if(status==="Cancelado")return "Cancelado";
 if(status==="Finalizado")return order.tipoEntrega==="pickup"?"Retirado":"Entregue";
 if(status==="Saiu para Entrega")return "Saiu para entrega";
 if(status==="Pronto")return order.tipoEntrega==="pickup"?"Pronto para retirada":"Pronto";
 if(status==="Em Produção")return "Em preparo";
 if(status==="Agendado")return "Agendado";
 if(status==="Pendente"&&order.acceptedAt)return "Aceito pela loja";
 if(status==="Pendente")return "Aguardando aceitação";
 return "Consulte o andamento";
};
function layout(title:string,body:string,cta:string,url:string,footer:string,preheader:string){
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"></head><body style="margin:0;padding:0;background:#f6f3ed;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">'+esc(preheader)+'</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:16px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#191917;color:#fff8ee;border-radius:20px;table-layout:fixed"><tr><td style="padding:24px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="50" valign="middle"><img src="'+origin+'/icon-192x192.png" width="44" height="44" alt="" style="display:block;border:0;border-radius:12px"></td><td valign="middle"><p style="margin:0;font-size:16px;font-weight:bold;letter-spacing:.5px;color:#ffcc24">DA FAMÍLIA LANCHES</p><p style="margin:4px 0 0;font-size:12px;color:#c8c1b6">Aqui o sabor é de casa.</p></td></tr></table><div style="border-top:1px solid #403d35;margin:22px 0 20px"></div><h1 style="margin:0 0 14px;font-size:26px;line-height:1.22;color:#fff8ee;overflow-wrap:anywhere">'+esc(title)+'</h1>'+body+'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px"><tr><td align="center" bgcolor="#ffcc24" style="border-radius:12px"><a href="'+esc(url)+'" style="display:block;padding:15px 10px;font-size:16px;line-height:1.3;font-weight:bold;text-decoration:none;color:#181818">'+esc(cta)+'</a></td></tr></table><p style="margin:14px 0 0;font-size:12px;line-height:1.5;text-align:center;color:#c8c1b6">Se o botão não abrir, <a href="'+esc(url)+'" style="color:#ffdb80;text-decoration:underline">acesse pelo link alternativo</a>.</p><div style="border-top:1px solid #403d35;margin:22px 0 14px"></div><div style="font-size:12px;color:#c8c1b6;line-height:1.5">'+footer+'</div></td></tr></table></td></tr></table></body></html>';
}
// Agrupa unidades repetidas SOMENTE por id estável (contrato de quantidade v1). Sem id, cada entrada permanece separada.
function groupedAddons(raw:unknown):string[]{
 if(!Array.isArray(raw))return [];
 const rows:{key:string;name:string;count:number}[]=[],byId=new Map<string,{key:string;name:string;count:number}>();
 for(const entry of raw.slice(0,20)){
  const a=record(entry),name=text(a.name??a.nome,80);
  if(!name)continue;
  const id=typeof a.id==="string"&&a.id.trim()?a.id.trim().slice(0,120):"";
  const found=id?byId.get(id):undefined;
  if(found){found.count+=1;continue;}
  const row={key:id,name,count:1};
  rows.push(row);
  if(id)byId.set(id,row);
 }
 return rows.map(r=>r.count>1?r.count+"× "+r.name:r.name);
}
export function orderEmail(id:string,order:Record<string,unknown>,pickupAddress="Rua Lázaro Martins Marciel (Rua 7), 164 - Jardim Quebec, Patos de Minas/MG"){
 const number=id.slice(-8).toUpperCase(),name=text(order.userName,120).split(/\s+/)[0]||"Cliente";
 const rawItems=Array.isArray(order.itens)?order.itens:[];
 // Keep even unusually large receipts below common email clipping thresholds.
 const items=rawItems.slice(0,20).map(row=>{
  const r=record(row),qty=r.quantity??r.qtd??r.quantidade;
  const quantity=typeof qty==="number"&&Number.isSafeInteger(qty)&&qty>0&&qty<=10000?qty:null;
  const unit=amount(r.price??r.preco),line=quantity!==null&&unit!==null?amount(Math.round(unit*100)*quantity/100):null;
  const addonRows=groupedAddons(r.selectedAddons);
  const addons=addonRows.slice(0,5);
  const moreAddons=addonRows.length>5;
  return {name:text(r.name??r.nome)||"Item do pedido",quantity,line,addons,moreAddons,image:orderEmailImage(r.image??r.imagem)};
 });
 const pickup=order.tipoEntrega==="pickup",delivery=order.tipoEntrega==="delivery";
 const detail=pickup?"Retirada no balcão: "+pickupAddress+".":delivery?"Entrega no endereço registrado no pedido.":"Confira a modalidade no acompanhamento.";
 const schedule=typeof order.scheduledFor==="string"&&Number.isFinite(Date.parse(order.scheduledFor))?"Agendamento: "+new Date(order.scheduledFor).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"";
 const method=order.metodoPagamento==="pix"?"Pix":order.metodoPagamento==="cartao"?"Cartão":order.metodoPagamento==="dinheiro"?"Dinheiro":"";
 const status=statusLabel(order),total=amount(order.total),subtotal=amount(order.subtotal),fee=amount(order.taxaEntrega),discount=amount(order.desconto);
 const subject="Recebemos seu pedido #"+number+" — Da Família Lanches",url=origin+"/?pedidos=1";
 const itemLabel=(i:typeof items[number])=>(i.quantity!==null?i.quantity+" × ":"")+i.name;
 const lineText=(i:typeof items[number])=>itemLabel(i)+(i.line!==null?" — "+money(i.line):"")+(i.addons.length?" ("+i.addons.join(", ")+")":"")+(i.moreAddons?" · Mais opções no acompanhamento":"");
 const totalText=total===null?"Total: consulte no acompanhamento":"Total: "+money(total);
 const summaryRows=[...(subtotal!==null?[[ "Subtotal",money(subtotal)]]:[]),...(delivery&&fee!==null?[["Entrega",money(fee)]]:[]),...(discount!==null&&discount>0?[["Desconto","− "+money(discount)]]:[])];
 const extra=rawItems.length>items.length?"Mais "+(rawItems.length-items.length)+" itens no acompanhamento.":"";
 const intro="Seu pedido foi registrado. Acompanhe a situação atual pelo cardápio.";
 const hasNotes=Boolean(text(order.observacao,300))||rawItems.some(row=>Boolean(text(record(row).observation??record(row).observacao,300)));
 const details=[detail,...(method?["Forma de pagamento: "+method]:[]),...(schedule?[schedule]:[]),...(hasNotes?["Observações do pedido disponíveis no acompanhamento."]:[])];
 const lines=["Olá, "+name+"! Obrigado pela preferência.",intro,"Pedido #"+number,"Situação registrada: "+status,...items.map(lineText),...(extra?[extra]:[]),...summaryRows.map(([label,value])=>label+": "+value),totalText,...details];
 const itemRows=items.map(i=>'<tr>'+ (i.image?'<td width="64" valign="top" style="padding:10px 8px 10px 0;border-bottom:1px solid #403d35"><img src="'+esc(i.image)+'" width="56" height="56" alt="" style="display:block;max-width:56px;max-height:56px;object-fit:contain;border-radius:8px;background:#302e28;border:0"></td>':'<td width="8" style="border-bottom:1px solid #403d35"></td>')+'<td valign="top" style="padding:10px 0;border-bottom:1px solid #403d35;overflow-wrap:anywhere;word-break:break-word"><p style="margin:0;color:#fff8ee;font-size:15px;font-weight:bold;line-height:1.4">'+esc(itemLabel(i))+'</p>'+(i.addons.length?'<p style="margin:5px 0 0;font-size:12px;line-height:1.4;color:#c8c1b6">'+esc(i.addons.join(", "))+'</p>':'')+(i.moreAddons?'<p style="margin:5px 0 0;font-size:12px;color:#c8c1b6">Mais opções no acompanhamento.</p>':"")+(i.line!==null?'<p style="margin:5px 0 0;color:#ffdb80;font-size:14px;font-weight:bold">'+esc(money(i.line))+'</p>':'')+'</td></tr>').join("");
 const amounts=summaryRows.map(([label,value])=>'<tr><td style="padding:5px 0;font-size:13px;color:#c8c1b6">'+esc(label)+'</td><td align="right" style="font-size:13px;color:#eeeae0;padding:5px 0">'+esc(value)+'</td></tr>').join("");
 const body='<p style="margin:0 0 14px;font-size:13px;color:#d4bd85">PEDIDO #'+esc(number)+'</p>'+paragraph("Olá, "+name+"! Obrigado pela preferência.")+paragraph(intro)+'<p style="margin:0 0 18px;padding:10px 12px;background:#302c21;border-radius:9px;color:#ffdb80;font-size:14px;line-height:1.4;font-weight:bold">'+esc(status)+'</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#252420" style="border-radius:14px;table-layout:fixed"><tr><td style="padding:14px"><p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;font-weight:bold;color:#d4bd85">RESUMO DO PEDIDO</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'+itemRows+'</table>'+(!items.length?paragraph("Confira os itens no acompanhamento."):"")+(extra?paragraph(extra):"")+'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px">'+amounts+'<tr><td style="padding:12px 0 4px;font-weight:bold;font-size:15px;color:#fff8ee">Total do pedido</td><td align="right" style="padding:12px 0 4px;font-weight:bold;font-size:19px;color:#ffcc24;overflow-wrap:anywhere">'+esc(total===null?"Consulte":money(total))+'</td></tr></table></td></tr></table><div style="margin-top:20px"><p style="margin:0 0 10px;font-size:13px;letter-spacing:1px;font-weight:bold;color:#d4bd85">'+(pickup?"RETIRADA":delivery?"ENTREGA":"DETALHES")+'</p>'+details.map(paragraph).join("")+'</div>';
 return {subject,textContent:lines.join("\n")+"\nAcompanhar meu pedido: "+url,htmlContent:layout("Pedido recebido!",body,"Acompanhar meu pedido",url,"Mensagem de serviço relacionada ao seu pedido. Obrigado por escolher a Da Família Lanches!","Pedido registrado. Consulte o resumo e acompanhe pelo cardápio.")};
}
export function retentionEmail(code:string,value:number,minimum:number,expiresAt:number,unsubscribe:string,type:"fixed"|"percent"="fixed"){
 const subject="Bateu saudade? Temos um carinho especial para você";
 const validity=new Date(expiresAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
 const benefit=type==="percent"?String(value)+"%":money(value);
 const url=origin+"/#beneficio="+encodeURIComponent(code);
 const lines=["Seu próximo pedido tem um desconto exclusivo de "+benefit+".","Benefício pessoal, válido até "+validity+". "+(minimum>0?"Pedido mínimo: "+money(minimum)+". ":"")+"Entre com a conta que recebeu este e-mail. Seu benefício será reconhecido no checkout, sem precisar digitar código. Uso único; não cumulativo."];
 const body='<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#252420" style="border-radius:14px;margin:8px 0 18px"><tr><td align="center" style="padding:18px"><p style="margin:0;color:#d4bd85;font-size:13px">SEU BENEFÍCIO PESSOAL</p><p style="margin:8px 0;color:#ffcc24;font-size:32px;font-weight:bold">'+esc(benefit)+'</p><p style="margin:0;color:#eeeae0;font-size:14px">Válido até '+esc(validity)+'</p></td></tr></table>'+lines.map(paragraph).join("");
 return {subject,textContent:lines.join("\n")+"\nAtivar meu benefício: "+url+"\nCancelar ofertas: "+unsubscribe,htmlContent:layout("Que saudade de você!",body,"Ativar meus "+benefit+" de desconto",url,'Você autorizou ofertas por e-mail. <a style="color:#ffdb80" href="'+esc(unsubscribe)+'">Cancelar recebimento</a>.',"Um benefício pessoal da Da Família Lanches.")};
}

// Conservative local headroom; provider account limits still apply across domains.
export const EMAIL_LIMITS={day:80,month:2400,retentionDay:15,retentionMonth:400} as const;
export function emailBudgetAllows(kind:string,day:Record<string,unknown>,month:Record<string,unknown>){
 const count=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:0;
 return (kind==="order"||kind==="retention")&&count(day.reserved)<EMAIL_LIMITS.day&&count(month.reserved)<EMAIL_LIMITS.month&&(kind!=="retention"||(count(day.retentionReserved)<EMAIL_LIMITS.retentionDay&&count(month.retentionReserved)<EMAIL_LIMITS.retentionMonth));
}
