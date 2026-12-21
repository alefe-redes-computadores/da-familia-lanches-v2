const fs=require('fs');const assert=require('assert');
const a=fs.readFileSync('src/app/page.module.css','utf8');
const b=fs.readFileSync('src/components/ui/ProductDetailsModal.module.css','utf8');
assert(/\.badges \.featured\{[^}]*max-width:100%/.test(a),'selo Sugestao da casa deve caber na foto');
assert(/\.r235BundleScope/.test(b)&&/padding:\s*9px 12px/.test(b),'aviso de porcao deve ser compacto');
console.log('ok selo e aviso compactos');
