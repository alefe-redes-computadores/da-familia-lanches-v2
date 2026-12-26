const fs=require('fs');const assert=require('assert');
const a=fs.readFileSync('src/app/page.module.css','utf8');
const b=fs.readFileSync('src/components/ui/ProductDetailsModal.module.css','utf8');
// O selo sobre a foto saiu: "Sugestão da casa" é uma linha de texto no item, que nunca cobre a imagem.
assert(/\.suggestionLine/.test(a)&&!/\.badges \.featured/.test(a),'sugestao da casa como linha, sem selo sobre a foto');
assert(/\.r235BundleScope/.test(b)&&/padding:\s*9px 12px/.test(b),'aviso de porcao deve ser compacto');
console.log('ok selo e aviso compactos');
