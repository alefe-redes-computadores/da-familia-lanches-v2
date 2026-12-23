// Autoridade dos dados na vitrine: enquanto o cardápio confirmado não chega, o catálogo local de reserva
// (preços/ofertas provisórios) não pode aparecer sob o esqueleto. Achado Muse HML-06.
const fs=require('fs'),assert=require('assert');
const page=fs.readFileSync('src/app/HomeView.tsx','utf8'),css=fs.readFileSync('src/app/page.module.css','utf8');
assert(/products:\s*catalogProducts[^}]*loading:\s*catalogLoading,\s*stale:\s*catalogStale/.test(page),'page deve separar catalogProducts de products e conhecer o cardápio guardado');
assert(/const catalogRevealed = !catalogLoading \|\| catalogStale;/.test(page)&&/const products = useMemo\(\(\) => \(catalogRevealed \? catalogProducts : \[\]\), \[catalogRevealed, catalogProducts\]\)/.test(page),'products só aparece com cardápio confirmado OU último confirmado guardado; nunca o de reserva');
const idx=(re)=>page.search(re);
assert(idx(/const products = useMemo/)>idx(/useCatalog\(/),'guarda de carregamento deve vir logo após useCatalog');
assert(/\{!catalogRevealed && <section className=\{styles\.catalogSkeleton\}/.test(page),'esqueleto só quando não há nada válido para mostrar (sem pisca-pisca com cardápio guardado)');
const client=fs.readFileSync('src/lib/publicCatalogClient.ts','utf8'),hook=fs.readFileSync('src/hooks/useCatalog.ts','utf8');
assert(/SNAPSHOT_MAX_AGE_MS = 30 \* 60_000/.test(client)&&/stale: true/.test(client)&&/stale:false\};\n    storeSnapshot\(payload\)/.test(client),'cardápio guardado vence em 30 min, nasce stale e só vira confirmado pela resposta do servidor');
assert(/!state\.stale && !force/.test(client),'stale sempre dispara a confirmação');
assert(/loading: !snapshot\.ready \|\| Boolean\(snapshot\.stale\)/.test(hook),'carrinho/checkout/Assist seguem tratando stale como NÃO confirmado');
assert(/snapshot\.stale \|\| snapshot\.error/.test(hook),'relações de composição só com dado confirmado');
assert(/\.offersReserve\{[^}]*animation:v43pulse[^}]*\}/.test(css)&&/prefers-reduced-motion:reduce\)\{\.offersReserve\{animation:none\}/.test(css),'reserva de ofertas pulsa como esqueleto e respeita movimento reduzido');
assert(/\.campaignReserve\{[^}]*animation:v43pulse/.test(css),'reserva de campanha também sinaliza carregamento');
console.log('OK catálogo de reserva não é exibido durante o carregamento; reservas sinalizam esqueleto');
