const fs=require('fs');const assert=require('assert');
const a=fs.readFileSync('src/app/page.module.css','utf8');
const b=fs.readFileSync('src/components/ui/ProductDetailsModal.module.css','utf8');
// O selo sobre a foto saiu: "Sugestão da casa" é uma linha de texto no item, que nunca cobre a imagem.
assert(/\.suggestionLine/.test(a)&&!/\.badges \.featured/.test(a),'sugestao da casa como linha, sem selo sobre a foto');
// O aviso longo de porções deixou de existir; a escolha explica a si mesma e a linha de quantidade é compacta.
assert(!/\.r235BundleScope/.test(b)&&/\.comboQuantity\{[^}]*padding:12px 0/.test(b),'combo sem aviso repetido e com linha compacta');
console.log('ok selo e aviso compactos');
