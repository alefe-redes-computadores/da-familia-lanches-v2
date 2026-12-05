import type { Metadata } from "next";
import { publicSeoCatalog } from "@/lib/integration/server/publicSeoCatalog";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import { ProductPublicPage } from "@/components/product/ProductPublicPage";
import { matchesProductRoute,productHref } from "@/lib/productRoutes";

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
  return <ProductPublicPage section={section} slug={slug} />;
}
