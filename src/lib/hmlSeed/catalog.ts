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

function sample(source: Product) {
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
    ...products.map((p) => ({ path: `CatalogoProdutos/${p.id}`, data: clean(sample(p)) })),
    ...ADDONS.map((a) => ({ path: `CatalogoAdicionais/${a.id}`, data: clean({ ...a, disponivel: a.disponivel !== false }) })),
  ];
}
