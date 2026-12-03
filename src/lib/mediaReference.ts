/** Managed media URL recognition is deliberately independent of feature flags for rollback. */
const KEY = /^(?:(?:catalog|produtos|combos|categorias)\/[a-z0-9-]{1,56}-[a-f0-9]{64}|(?:campaign|banners)\/[a-z0-9][a-z0-9_-]{2,69}-(?:desktop|mobile)-[a-f0-9]{64})\.webp$/;
const RAW = "https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/";
const CDN = /^https:\/\/(?:media|cdn|midia)\.dafamilialanches\.com\.br\//;
export function managedMediaKey(source:string):string|null {
  const key=source.startsWith(RAW)?source.slice(RAW.length):CDN.test(source)?source.replace(CDN,""):null;
  return key&&KEY.test(key)?key:null;
}
export function resilientMediaSource(source: string): string {
  const key=managedMediaKey(source);
  return key ? "/api/public/media/" + key : source;
}

/** CDN is a delivery preference only. Persist the independent GitHub reference;
 * a release rollback never needs a database rewrite. Explicit false disables
 * the new read preference at build time. Never transform arbitrary URLs. */
export function cdnReadCandidates(candidates: readonly string[], reference: string, enabled = process.env.NEXT_PUBLIC_DFL_CDN_READ_ENABLED !== "false"): string[] {
  const key = managedMediaKey(reference);
  if (!enabled || !key) return [...candidates];
  const origin = "https://media.dafamilialanches.com.br/";
  // New banner objects use banners/ on R2, but the persisted mirror uses campaign/.
  // Historical campaign/ remains a valid origin key.
  const keys = key.startsWith("campaign/") ? ["banners/" + key.slice(9), key] : [key];
  return Array.from(new Set([...keys.map(k => origin + k), ...candidates]));
}
