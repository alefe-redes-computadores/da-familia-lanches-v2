import fs from "node:fs";
const r=p=>fs.readFileSync(p,"utf8"),ok=(v,m)=>{if(!v)throw new Error(`V54.1: ${m}`);console.log("OK:",m)};
const c=r("src/lib/catalog.ts"),css=r("src/components/layout/MobileDrawerMenu.module.css");
ok(c.includes('[a-zA-Z0-9._-]+\\.(?:png|jpe?g)'),"resolver reconhece PNG/JPG legado");
ok(c.includes('/\\.(?:png|jpe?g)$/i, ".webp"'),"resolver troca extensão por WebP");
ok(!c.includes('[a-zA-Z0-9._-]+\\\\.(?:png|jpe?g)'),"escape duplicado removido");
// Menu claro em linhas (prancha CX19): protege largura limitada, rolagem interna e linhas compactas, não a aparência antiga.
ok(/\.drawer\{[^}]*width:min\(\d+vw,\d+px\)/.test(css),"drawer não ocupa a tela toda");
ok(/\.drawer\{[^}]*max-height:100dvh[^}]*overflow-y:auto/.test(css),"drawer rola por dentro");
ok(/\.row,\.bao,\.hours\{[^}]*min-height:52px/.test(css),"atalhos em linhas compactas e tocáveis");
console.log("\nDFL SITE V54.1 IMAGE + DRAWER HOTFIX — ZERO ERROS");
