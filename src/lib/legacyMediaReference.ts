import { legacyMediaMap } from "./generatedLegacyMedia";

/** Exact public allowlist generated only for files matching the certified SHA-256. */
export function legacyMediaBackup(source: string): string {
  return Object.prototype.hasOwnProperty.call(legacyMediaMap,source) ? legacyMediaMap[source] : source;
}
/** Primary route, independent raw mirror, then the untouched historical source. */
export function mediaFallbacks(preferred:string,backup:string,original:string): string[] {
  return Array.from(new Set([preferred,backup,original]));
}
