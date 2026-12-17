import type { Metadata } from "next";
import { publicSeoCatalog } from "@/lib/integration/server/publicSeoCatalog";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import { ProductPublicPage } from "@/components/product/ProductPublicPage";
import { matchesProductRoute,productHref } from "@/lib/productRoutes";
import { preloadableCatalogImage } from "@/lib/catalogImageSource";
import { productSchema } from "@/lib/publicProductSchema";
import { jsonLd } from "@/lib/publicRestaurantSchema";

export const dynamic="force-dynamic";
type Props = { params: Promise<{ section: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, slug } = await params;
  const {products,verified}=await publicSeoCatalog();
  const product = products.find((item) => matchesProductRoute(item, section, slug));
  if (!product) return { title: "Cardápio", description: "Conheça o cardápio da Da Família Lanches.",robots:{index:false,follow:true} };
  return {
    title: product.name,
    robots:{index:verified,follow:true},
    description: `${product.description} Peça pelo site da Da Família Lanches.`,
    alternates: { canonical: SITE_ORIGIN+productHref(product) },
    openGraph: { title: `${product.name} | Da Família Lanches`, description: product.description, url: SITE_ORIGIN+productHref(product), images: [{ url: product.image }] },
  };
}

export default async function ProductRoute({ params }: Props) {
  const { section, slug } = await params;
  // LCP: a pagina e de cliente e so mostra o produto depois do catalogo carregar, entao a imagem so seria
  // pedida apos a hidratacao. O servidor ja conhece o produto (snapshot cacheado do catalogo): avisa o navegador
  // para baixar a imagem principal em paralelo ao JavaScript. So dica de rede; nada muda na tela.
  let image: string | null = null;
  let schema: ReturnType<typeof productSchema> = null;
  try {
    const { products, verified } = await publicSeoCatalog();
    const product = products.find((item) => matchesProductRoute(item, section, slug));
    image = product ? preloadableCatalogImage(product.image) : null;
    // Preço/disponibilidade só vão para os buscadores com catálogo confirmado (nunca do fallback local).
    schema = product && verified ? productSchema(product, image) : null;
  } catch { /* sem preload: comportamento anterior */ }
  return <>
    {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}
    {image && <link rel="preload" as="image" href={image} fetchPriority="high" />}
    <ProductPublicPage section={section} slug={slug} />
  </>;
}
