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
const money=(x:unknown)=>Number(x||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const origin="https://dafamilialanches.com.br";
function layout(title:string,body:string,cta:string,url:string,footer:string){
 return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><body style="margin:0;background:#f6f3ed;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:560px;background:#1b1a17;color:#fff8ee;border-radius:18px"><tr><td style="padding:28px"><p style="font-size:13px;letter-spacing:2px;color:#ffd46c">DA FAMÍLIA LANCHES</p><h1 style="font-size:25px;line-height:1.2">'+escapeHtml(title)+'</h1>'+body+'<p style="margin:28px 0"><a style="display:inline-block;background:#ffca28;color:#181818;padding:14px 22px;border-radius:10px;font-weight:bold;text-decoration:none" href="'+escapeHtml(url)+'">'+escapeHtml(cta)+'</a></p><p style="font-size:12px;word-break:break-all;color:#ddd">'+escapeHtml(url)+'</p><div style="font-size:12px;color:#c8c1b6;line-height:1.5">'+footer+'</div></td></tr></table></td></tr></table></body></html>';
}
export function orderEmail(id:string,order:Record<string,unknown>){
 const number=id.slice(-8).toUpperCase(),name=String(order.userName||"Cliente").split(" ")[0].slice(0,60);
 const items=Array.isArray(order.itens)?order.itens.slice(0,80).map(row=>{
 const r=row&&typeof row==="object"?row as Record<string,unknown>:{};
 return String(r.quantity??r.qtd??r.quantidade??1)+" × "+String(r.name??r.nome??"Item do pedido").slice(0,150);
 }):[];
 const pickup=order.tipoEntrega==="pickup";
 const schedule=typeof order.scheduledFor==="string"&&Number.isFinite(Date.parse(order.scheduledFor))?new Date(order.scheduledFor).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Confira o andamento no cardápio.";
 const detail=pickup?"Retirada no balcão: Rua Lázaro Martins Marciel (Rua 7), 164 - Jardim Quebec, Patos de Minas/MG.":"Entrega no endereço registrado no pedido.";
 const subject="Recebemos seu pedido #"+number+" — Da Família Lanches";
 const url=origin+"/?pedidos=1";
 const lines=["Olá, "+name+"! Obrigado pela preferência.","Seu pedido foi registrado. Aguarde a aceitação e o andamento pela loja.",...items,"Total: "+money(order.total),detail,schedule];
 return {subject,textContent:lines.join("\n")+"\nAcompanhar meu pedido: "+url,htmlContent:layout(subject,lines.map(l=>"<p>"+escapeHtml(l)+"</p>").join(""),"Acompanhar meu pedido",url,"Mensagem de serviço relacionada ao seu pedido.")};
}
export function retentionEmail(code:string,value:number,minimum:number,expiresAt:number,unsubscribe:string,type:"fixed"|"percent"="fixed"){
 const subject="Bateu saudade? Temos um carinho especial para você";
 const validity=new Date(expiresAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
 const benefit=type==="percent"?String(value)+"%":money(value);
 const url=origin+"/#beneficio="+encodeURIComponent(code);
 const lines=["Seu próximo pedido tem um desconto exclusivo de "+benefit+".","Benefício pessoal, válido até "+validity+". "+(minimum>0?"Pedido mínimo: "+money(minimum)+". ":"")+"Entre com a conta que recebeu este e-mail. Seu benefício será reconhecido no checkout, sem precisar digitar código. Uso único; não cumulativo."];
 return {subject,textContent:lines.join("\n")+"\nAtivar meu benefício: "+url+"\nCancelar ofertas: "+unsubscribe,htmlContent:layout(subject,lines.map(l=>"<p>"+escapeHtml(l)+"</p>").join(""),"Ativar meus "+benefit+" de desconto",url,'Você autorizou ofertas por e-mail. <a style="color:#ffd46c" href="'+escapeHtml(unsubscribe)+'">Cancelar recebimento</a>.')};
}

// Conservative local headroom; provider account limits still apply across domains.
export const EMAIL_LIMITS={day:80,month:2400,retentionDay:15,retentionMonth:400} as const;
export function emailBudgetAllows(kind:string,day:Record<string,unknown>,month:Record<string,unknown>){
 const count=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:0;
 return (kind==="order"||kind==="retention")&&count(day.reserved)<EMAIL_LIMITS.day&&count(month.reserved)<EMAIL_LIMITS.month&&(kind!=="retention"||(count(day.retentionReserved)<EMAIL_LIMITS.retentionDay&&count(month.retentionReserved)<EMAIL_LIMITS.retentionMonth));
}
