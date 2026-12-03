import { legacyMediaMap } from "./generatedLegacyMedia";

/** Exact public allowlist generated only for files matching the certified SHA-256. */
export function legacyMediaBackup(source: string): string {
  return Object.prototype.hasOwnProperty.call(legacyMediaMap,source) ? legacyMediaMap[source] : source;
}
/** Primary route, independent raw mirror, then the untouched historical source. */
export function mediaFallbacks(preferred:string,backup:string,original:string): string[] {
  // A saved CDN URL is never a single point of failure, even if the flag is later disabled.
  const cdn=/^https:\/\/(?:media|cdn|midia)\.dafamilialanches\.com\.br\/(.+)$/.exec(original);
  if(cdn&&preferred.startsWith("/api/public/media/")){
    const key=cdn[1].startsWith("banners/")?"campaign/"+cdn[1].slice(8):cdn[1];
    return Array.from(new Set([original,preferred,"https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/"+key]));
  }
  return Array.from(new Set([preferred,backup,original]));
}
