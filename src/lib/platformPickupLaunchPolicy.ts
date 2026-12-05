/** One-time owner-authorized launch, Dec 5, 2026. Not a recurring schedule. */
export const PLATFORM_LAUNCH_AUTHORIZED_AT = Date.parse("2026-12-05T19:26:00Z");
export const PLATFORM_LAUNCH_EXPIRES_AT = Date.parse("2026-12-06T03:00:00Z");
export const PLATFORM_LAUNCH_MARKER = "platformsPickupLaunch20261205";
export function isPlatformLaunchWindow(environment:string|undefined,host:string,now:number){
 return environment==="production"&&host==="dafamilialanches.vercel.app"&&now>=PLATFORM_LAUNCH_AUTHORIZED_AT&&now<PLATFORM_LAUNCH_EXPIRES_AT;
}
export function decidePlatformLaunch(data:Record<string,unknown>,updatedAt:number){
 if(data[PLATFORM_LAUNCH_MARKER]===true||data.mode==="platforms_pickup_only")return "already_active_or_applied";
 if(!Number.isFinite(updatedAt)||updatedAt>PLATFORM_LAUNCH_AUTHORIZED_AT)return "newer_admin_configuration_preserved";
 return "activate";
}
