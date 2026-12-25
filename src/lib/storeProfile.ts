/**
 * Cadastro institucional da loja (`settings/storeProfile`): nome, descrição, endereço e localização.
 * Uma autoridade por informação: horários ficam em `settings/loja`; WhatsApp, Instagram e plataformas na Central de canais.
 * A chave Pix não entra aqui (mexe com dinheiro). Sem cadastro, vale o que já estava publicado no Site.
 */
import { BUSINESS_CONTACT } from "@/lib/businessContact";

export const STORE_PROFILE_DOC = "storeProfile";
export type StoreProfile = { name: string; description: string; street: string; district: string; city: string; state: string; cep: string; reference: string; mapsUrl: string };

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  name: "Da Família Lanches", description: "",
  street: "Rua Lázaro Martins Marciel (Rua 7), 164", district: "Jardim Quebec", city: "Patos de Minas", state: "MG",
  cep: "", reference: "", mapsUrl: "",
};
const LIMITS: Record<keyof StoreProfile, number> = { name: 60, description: 240, street: 120, district: 60, city: 60, state: 2, cep: 9, reference: 140, mapsUrl: 300 };
const REQUIRED: (keyof StoreProfile)[] = ["name", "street", "district", "city", "state"];

const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
export const formatCep = (value: string) => { const digits = value.replace(/\D/g, "").slice(0, 8); return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : ""; };
export function safeMapsUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password && /(^|\.)(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl)$/i.test(url.hostname) ? url.toString() : "";
  } catch { return ""; }
}

export function normalizeStoreProfile(raw: unknown): StoreProfile {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const profile = { ...DEFAULT_STORE_PROFILE };
  for (const key of Object.keys(profile) as (keyof StoreProfile)[]) {
    const value = clean(source[key], LIMITS[key]);
    if (value || (!REQUIRED.includes(key) && key in source)) profile[key] = value;
  }
  profile.state = profile.state.toUpperCase();
  profile.cep = formatCep(profile.cep);
  profile.mapsUrl = safeMapsUrl(profile.mapsUrl);
  return profile;
}

export const storeAddressLine = (p: StoreProfile) => `${p.street} - ${p.district}, ${p.city}/${p.state}`;
export const storeMapsUrl = (p: StoreProfile) => p.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.street}, ${p.district}, ${p.city} - ${p.state}`)}`;

/** O que o Bão aponta ao gestor: falta ou incoerência que o cliente sentiria. Nada é inventado nem corrigido sozinho. */
export function storeProfileGaps(input: Partial<Record<keyof StoreProfile, string>>): string[] {
  const text = (key: keyof StoreProfile) => (input[key] ?? "").trim();
  const gaps: string[] = [];
  for (const [key, label] of [["name", "o nome"], ["street", "a rua e o número"], ["district", "o bairro"], ["city", "a cidade"], ["state", "o estado"]] as const) if (!text(key)) gaps.push(`Falta ${label}.`);
  if (text("street") && !/\d/.test(text("street")) && !/s\/n/i.test(text("street"))) gaps.push("A rua está sem número.");
  if (!text("cep")) gaps.push("Falta o CEP.");
  else if (!formatCep(text("cep"))) gaps.push("O CEP precisa ter 8 números.");
  if (!text("reference")) gaps.push("Falta um ponto de referência para quem vai retirar.");
  if (text("mapsUrl") && !safeMapsUrl(text("mapsUrl"))) gaps.push("O link do mapa precisa ser do Google Maps.");
  if (!text("description")) gaps.push("Falta a descrição da loja.");
  return gaps;
}
/** Campo onde se resolve a primeira pendência apontada. */
export function storeProfileGapField(gap: string): keyof StoreProfile {
  const rules: [RegExp, keyof StoreProfile][] = [[/o nome/, "name"], [/rua/i, "street"], [/bairro/, "district"], [/cidade/, "city"], [/estado/, "state"], [/CEP/, "cep"], [/referência/, "reference"], [/mapa/, "mapsUrl"]];
  return rules.find(([pattern]) => pattern.test(gap))?.[1] ?? "description";
}
export const PUBLISHED_ADDRESS = BUSINESS_CONTACT.address;
