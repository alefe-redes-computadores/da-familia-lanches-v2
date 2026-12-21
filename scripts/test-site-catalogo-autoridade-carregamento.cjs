// Autoridade dos dados na vitrine: enquanto o cardápio confirmado não chega, o catálogo local de reserva
// (preços/ofertas provisórios) não pode aparecer sob o esqueleto. Achado Muse HML-06.
const fs=require('fs'),assert=require('assert');
const page=fs.readFileSync('src/app/page.tsx','utf8'),css=fs.readFileSync('src/app/page.module.css','utf8');
assert(/products:\s*catalogProducts[^}]*loading:\s*catalogLoading/.test(page),'page deve separar catalogProducts de products');
assert(/const products = useMemo\(\(\) => \(catalogLoading \? \[\] : catalogProducts\), \[catalogLoading, catalogProducts\]\)/.test(page),'products deve ficar vazio enquanto carrega');
const idx=(re)=>page.search(re);
assert(idx(/const products = useMemo/)>idx(/useCatalog\(/),'guarda de carregamento deve vir logo após useCatalog');
assert(/catalogSkeleton/.test(page)&&/catalogLoading/.test(page),'esqueleto continua presente durante o carregamento');
assert(/\.offersReserve\{animation:v43pulse[^}]*\}/.test(css)&&/prefers-reduced-motion:reduce\)\{\.offersReserve\{animation:none\}\}/.test(css),'reserva de ofertas pulsa como esqueleto e respeita movimento reduzido');
assert(/\.campaignReserve\{[^}]*animation:v43pulse/.test(css),'reserva de campanha também sinaliza carregamento');
console.log('OK catálogo de reserva não é exibido durante o carregamento; reservas sinalizam esqueleto');
