import type { Metadata } from "next";
import Link from "next/link";
import { publicSeoCatalog } from "@/lib/integration/server/publicSeoCatalog";
import { readCommercialLinks } from "@/lib/integration/server/commercialLinks";
import { commercialLinkState, findCommercialLink, publicCampaignProductLabel } from "@/lib/commercialLinks";
import { ProductPublicPage } from "@/components/product/ProductPublicPage";
import { CampaignLinkContext } from "@/components/product/CampaignLinkContext";
import { productHref, productPublicSection, productPublicSlug } from "@/lib/productRoutes";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import styles from "@/components/product/CampaignLinkContext.module.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ code: string }> };

// Validacao no momento do acesso: configuracao (situacao/vigencia) + produto no catalogo canonico.
async function resolve(code: string) {
  const [{ links, degraded }, { products, verified }] = await Promise.all([readCommercialLinks(), publicSeoCatalog()]);
  const link = findCommercialLink(links, code);
  const state = link ? commercialLinkState(link) : null;
  const product = link ? products.find((item) => item.id === link.productId) : undefined;
  return { link, state, product, verified, degraded };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const { link, state, product, verified, degraded } = await resolve(code);
  // Sempre fora do indice: o endereco canonico do produto e que vale para buscadores.
  const base: Metadata = { robots: { index: false, follow: true } };
  if (!link || degraded || !verified || state !== "active" || !product) return { ...base, title: "Oferta" };
  return {
    ...base,
    title: publicCampaignProductLabel(product,verified),
    description: `${product.description} Peça pelo site da Da Família Lanches.`,
    alternates: { canonical: SITE_ORIGIN + productHref(product) },
    openGraph: { title: `${publicCampaignProductLabel(product,verified)} | Da Família Lanches`, description: product.description, url: SITE_ORIGIN + `/p/${link.code}`, images: [{ url: product.image }] },
  };
}

const REASON: Record<string, string> = {
  paused: "Esta oferta está pausada no momento.",
  scheduled: "Esta oferta ainda não começou.",
  expired: "Esta oferta já terminou.",
};

export default async function CampaignLinkRoute({ params }: Props) {
  const { code } = await params;
  const { link, state, product, verified, degraded } = await resolve(code);
  // Catalogo nao confirmado (fallback local): nao declara "indisponivel"; a pagina confere no catalogo ao vivo.
  if (link && state === "active" && (product || !verified)) {
    return <>
      {!degraded&&verified&&product?.disponivel===true&&<CampaignLinkContext code={link.code} label={publicCampaignProductLabel(product,verified)} endsAt={link.endsAt} productId={link.productId} />}
      <ProductPublicPage section={product ? productPublicSection(product) : "ofertas"} slug={product ? productPublicSlug(product) : link.code} productId={link.productId} />
    </>;
  }
  const reason = !link ? "Não encontramos esta oferta." : state !== "active" ? REASON[state || "expired"] : "Este item está indisponível no momento.";
  return <main className={styles.closed} data-testid="campaign-closed">
    <span>OFERTA</span>
    <h1>{reason}</h1>
    <p>Você não será cobrado por nenhum preço antigo: o valor final aparece sempre no cardápio, na hora de pedir.</p>
    <Link className={styles.menuLink} href="/">Ver as ofertas do cardápio</Link>
  </main>;
}
