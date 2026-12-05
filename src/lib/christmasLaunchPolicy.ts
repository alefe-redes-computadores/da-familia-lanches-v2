/** Ativação única autorizada pelo proprietário, sem sobrescrever edição posterior. */
export const CHRISTMAS_LAUNCH_AUTHORIZED_AT=Date.parse("2026-12-05T20:40:22Z");
export const CHRISTMAS_LAUNCH_EXPIRES_AT=Date.parse("2026-12-06T03:00:00Z");
export const CHRISTMAS_LAUNCH_MARKER="christmasLaunch20261205";
export function isChristmasLaunchWindow(environment:string|undefined,host:string,now:number){
 return environment==="production"&&host==="dafamilialanches.vercel.app"&&now>=CHRISTMAS_LAUNCH_AUTHORIZED_AT&&now<CHRISTMAS_LAUNCH_EXPIRES_AT;
}
export function decideChristmasLaunch(data:Record<string,unknown>,updatedAt:number,today:string){
 if(data[CHRISTMAS_LAUNCH_MARKER]===true)return {code:"already_applied"} as const;
 if(!Number.isFinite(updatedAt)||updatedAt>CHRISTMAS_LAUNCH_AUTHORIZED_AT)return {code:"newer_admin_configuration_preserved"} as const;
 if(!Array.isArray(data.items))return {code:"missing_configuration"} as const;
 const matches=data.items.map((item,index)=>({item,index})).filter(({item})=>item&&typeof item==="object"&&item.id==="natal-da-familia-2026");
 if(matches.length!==1)return {code:"missing_configuration"} as const;
 const {item,index}=matches[0];
 if(item.status==="active"||item.status==="scheduled")return {code:"already_active_or_scheduled"} as const;
 if(item.status!=="draft"||typeof item.startsOn!=="string"||typeof item.endsOn!=="string"||item.startsOn>today||item.endsOn<today)return {code:"admin_configuration_preserved"} as const;
 if(!Array.isArray(item.offerProductIds)||item.offerProductIds.length===0)return {code:"admin_configuration_preserved"} as const;
 return {code:"activate",index} as const;
}
