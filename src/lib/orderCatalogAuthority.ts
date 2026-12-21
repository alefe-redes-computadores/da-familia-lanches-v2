import type {Product} from "@/data/products";
import type {Addon} from "@/data/addons";
import {normalizeRemoteProductRecord,normalizeRemoteAddonRecord} from "@/lib/catalog";
type Raw=Record<string,unknown>;
/** Same published projection used by browsing, checkout and revisions.
 * Static seed objects must not supply price, composition or availability. */
export function remoteProduct(id:string,raw:Raw):Product|null {
 return normalizeRemoteProductRecord(id,raw);
}
export function remoteAddon(id:string,raw:Raw):Addon|null {
 return normalizeRemoteAddonRecord(id,raw);
}
export function stripUndefinedOrderFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefinedOrderFields);
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(([key, field]) => [key, stripUndefinedOrderFields(field)]));
  }
  return value;
}

