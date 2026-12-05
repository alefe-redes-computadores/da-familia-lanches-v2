export const PLATFORM_REPLY_MESSAGE = "🍔 *Olá! Seja bem-vindo à Da Família Lanches!*\n\nHoje nossas entregas estão sendo realizadas exclusivamente pelas plataformas parceiras.\n\n🛍️ *Quer pedir para retirada no balcão?*\nMonte seu pedido em nosso site:\nhttps://dafamilialanches.vercel.app\n\n🛵 *Prefere receber em casa?*\n\n🟡 *99Food*\n• Da Família Lanches\nhttps://oia.99app.com/dlp9/dR7KYG\n• Da Família Lanches Premium\nhttps://oia.99app.com/dlp9/4K0zJq\n\n💛 *Keeta*\n• Da Família Lanches\nhttps://url-eu.mykeeta.com/holO5cUz\n\nObrigado pela preferência! ❤️";
export function platformReplyPolicy(raw:Record<string,unknown>,revision:number,now=Date.now()){
 const delay=raw.platformReplyDelaySeconds;
 const shift=new Date(now-9*3600_000).toISOString().slice(0,10); // 06:00 BRT, including the previous night's close.
 return {enabled:raw.mode==="platforms_pickup_only"&&raw.platformReplyEnabled!==false&&Number.isFinite(revision)&&revision>0,delaySeconds:delay===0||delay===30||delay===180?delay:10,revision,shift};
}
