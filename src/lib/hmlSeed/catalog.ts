/** Cardápio fictício da homologação. O Site só mostra catálogo publicado, então a HML precisa do seu. */
import { products, type Product } from '../../data/products';
import { ADDONS } from '../../data/addons';
import { FALLBACK_CATEGORIES } from '../catalogCategories';
import { removableIngredientCandidates } from '../catalogRemovableIngredients';
import { HML_MARK, HML_SEED_VERSION, type SeedDoc } from './policy';

export const HML_CATALOG_COLLECTIONS = ['CatalogoProdutos', 'CatalogoAdicionais', 'CatalogoCategorias'] as const;
export const HML_CATALOG_SNAPSHOT = 'public_materialized/catalog_v1';
/** `cleared: true` = o administrador apagou o cardápio de propósito; a carga automática respeita. */
export const HML_CATALOG_STATE = 'hml_state/catalog';

// Cenários de ingredientes: retirada permitida, sem retirada (preparado como está) e "ainda não definido" (os demais).
const WITH_REMOVALS = new Set(['uai', 'trem', 'armaria', 'bitela', 'apruma', 'peleja']);
const NO_REMOVALS = new Set(['bao']);
const FIXED_LINE = /^(p[ãa]o|hamb[úu]rguer)/i;
/** Pausados também na vitrine real: evita duas ofertas quase iguais de Uai na homologação. */
const PAUSED = new Set(['promo-2', 'promo-4']);

// Composição fictícia para os lanches que o código não descreve: um sem retirada, outro ainda não revisado.
const FICTITIOUS_DETAILS: Record<string, string[]> = { bao: ['Pão', 'Hambúrguer', 'Alface', 'Tomate', 'Mussarela'], cadim: ['Pão', 'Hambúrguer', 'Filé de frango', 'Bacon', 'Milho'] };

/** A regra de retirada exige linha começando por letra: "2 presuntos" vira "Presuntos (2)". */
const label = (line: string) => line.replace(/^(\d+)\s+(.+)$/, (_, n: string, name: string) => `${name.charAt(0).toUpperCase()}${name.slice(1)} (${n})`);

// Os cartazes da loja trazem telefone e endereço reais: na homologação entram fotos sem texto.
const CREATIVE = /^\/img\/(combo-|promo)/;
const cleanPhoto = (id: string) => `/img/combo${([...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4) + 1}.webp`;
/** Preço confirmado pelo proprietário para o lanche Bão (23/12/2026). O preço real da loja é o do Admin. */
const HML_PRICES: Record<string, number> = { bao: 12 };

/** Oferta do link de campanha `/p/5uai`, cadastrada só no Admin real. Aqui entra com o nome e o preço do próprio link;
 * a composição não está registrada em lugar nenhum e por isso não é inventada. */
export const HML_CAMPAIGN_PRODUCTS: Product[] = [{ id: 'combo-5-uai', name: '5 Uai', description: 'Oferta fictícia da homologação.', price: 49.99, image: '/img/combo1.webp', category: 'promocoes', disponivel: true, promoPlacement: 'none' }];

/** O que mudou no cardápio fictício já publicado: só vale enquanto o cadastro ainda tem o valor antigo. */
export function hmlCatalogCorrections(): { path: string; field: 'image' | 'price'; from: string | number; to: string | number }[] {
  return products.flatMap((p) => [
    ...(CREATIVE.test(p.image) ? [{ path: `CatalogoProdutos/${p.id}`, field: 'image' as const, from: p.image, to: cleanPhoto(p.id) }] : []),
    ...(HML_PRICES[p.id] !== undefined && HML_PRICES[p.id] !== p.price ? [{ path: `CatalogoProdutos/${p.id}`, field: 'price' as const, from: p.price, to: HML_PRICES[p.id] }] : []),
  ]);
}

function sample(input: Product) {
  const source = { ...input, ...(CREATIVE.test(input.image) ? { image: cleanPhoto(input.id) } : {}), ...(HML_PRICES[input.id] !== undefined ? { price: HML_PRICES[input.id] } : {}) };
  const listed = FICTITIOUS_DETAILS[source.id] ? { ...source, detailsItems: FICTITIOUS_DETAILS[source.id] } : source;
  const p = WITH_REMOVALS.has(listed.id) ? { ...listed, detailsItems: listed.detailsItems?.map(label) } : listed;
  const base = { ...p, disponivel: p.disponivel !== false && !PAUSED.has(p.id) };
  if (WITH_REMOVALS.has(p.id)) return { ...base, ingredientsComplete: true, removableIngredients: removableIngredientCandidates(p.detailsItems).filter((i) => !FIXED_LINE.test(i.label)) };
  if (NO_REMOVALS.has(p.id)) return { ...base, ingredientsComplete: true, noRemovalsAllowed: true };
  return base;
}

const clean = (value: object) => ({ ...JSON.parse(JSON.stringify(value)), [HML_MARK]: true, hmlSeedVersion: HML_SEED_VERSION });
export function buildCatalogDocs(): SeedDoc[] {
  return [
    ...FALLBACK_CATEGORIES.map((c) => ({ path: `CatalogoCategorias/${c.id}`, data: clean(c) })),
    ...[...products, ...HML_CAMPAIGN_PRODUCTS].map((p) => ({ path: `CatalogoProdutos/${p.id}`, data: clean(sample(p)) })),
    ...ADDONS.map((a) => ({ path: `CatalogoAdicionais/${a.id}`, data: clean({ ...a, disponivel: a.disponivel !== false }) })),
  ];
}
