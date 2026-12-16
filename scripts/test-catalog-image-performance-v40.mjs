import fs from "node:fs";
const read=(p)=>fs.readFileSync(p,"utf8");
const ok=(v,m)=>{if(!v)throw new Error(`V40: ${m}`);console.log("OK:",m)};

const home=read("src/app/page.tsx");
const admin=read("src/components/admin/CatalogAdmin.tsx");
const modal=read("src/components/ui/ProductDetailsModal.tsx");
const product=read("src/components/product/ProductPublicPage.tsx");
const image=read("src/components/ui/CatalogImage.tsx");
const config=read("next.config.ts");
const css=read("src/components/admin/CatalogAdmin.module.css");

ok(image.includes('from "next/image"'),"componente de catálogo usa Next Image");
ok(image.includes("sizes={sizes}"),"imagem responsiva possui sizes");
ok(image.includes('quality = 72'),"qualidade otimizada tem padrão explícito");
ok(config.includes('"image/avif"')&&config.includes('"image/webp"'),"AVIF/WebP habilitados");
ok(config.includes("minimumCacheTTL"),"cache longo de imagem habilitado");
ok(config.includes("raw.githubusercontent.com"),"pipeline futuro do GitHub permitido");
ok(home.includes("priority={promoIndex === 0&&!bannerEligible}"),"primeira oferta recebe prioridade somente quando banner não é LCP");
// V87: o card compacto (ate 560px) usa 37vw; manter o breakpoint 640px em 50vw.
// Verifica os tamanhos do card real, nao um prefixo antigo que ignora smartphones.
const publicCardSizes = home.match(/<CatalogImage\s+src=\{variant\?\.image\|\|product\.image\}\s+fallbackSrc=\{variant\?\.image\?product\.image:undefined\}\s+alt=\{product\.name\}\s+sizes="([^"]+)"/)?.[1] ?? "";
ok(image.includes("originalCandidates")&&image.includes("fallbackBackup")&&image.includes("current===step&&current<candidates.length?current+1:current")&&image.includes("if(!displaySource)return")&&image.includes("key={JSON.stringify([source,fallback])}"),"imagem editorial mantém fallback ao produto canônico e tentativas limitadas");
ok(publicCardSizes.includes("(max-width: 560px) 37vw") &&
   publicCardSizes.includes("(max-width: 640px) 50vw") &&
   publicCardSizes.includes("(max-width: 1100px) 33vw") &&
   publicCardSizes.endsWith(", 280px"), "cards públicos têm sizes responsivo");
// R277: o novo thumbnail da R276 usa Next Image em contêiner quadrado de 88px.
const adminThumb=admin.includes('<div className={styles.r276Thumb}><CatalogImage src={product.image} alt="" sizes="88px" quality={72} /></div>');
ok(adminThumb && css.includes('.product .r276Thumb') && css.includes('aspect-ratio:1') && css.includes('object-fit:contain'),"thumbnail quadrado do admin otimizado");
ok(modal.includes("CatalogImage"),"modal de produto otimizado");
ok(product.includes("CatalogImage"),"página pública de produto otimizada");
ok((css.match(/!important/g)||[]).length<=397,"dívida !important não aumentou");
ok(!home.includes('<img src={product.image}'),"home não baixa original via img comum");
console.log("============================================================");
console.log("DFL SITE V40 R1 — CATALOG IMAGE PERFORMANCE — ZERO ERROS");
console.log("============================================================");
