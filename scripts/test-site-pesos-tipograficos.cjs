"use strict";
// Maturidade visual transversal: um só conjunto de pesos para cliente e Admin, sem negrito extra-pesado.
const fs=require("node:fs"),path=require("node:path");
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith(".css")?[path.join(d,e.name)]:[]);
const a=(c,m)=>{if(!c){console.error("FALHOU: "+m);process.exit(1)}};
for(const f of walk("src")){const s=fs.readFileSync(f,"utf8");
 a(!/font-weight\s*:\s*(?:[89]\d\d|1000|750|bold)\b/.test(s),f+": peso acima da escala (use --fw-medium/--fw-strong/--fw-title)");
 a(!/\bfont\s*:\s*(?:italic\s+)?(?:[89]\d\d|1000)\s/.test(s),f+": atalho font com peso acima da escala");}
const g=fs.readFileSync("src/app/globals.css","utf8");
a(/--fw-medium:500;--fw-strong:600;--fw-title:600/.test(g),"escala única declarada em globals.css");
a(!/font-variation-settings\s*:\s*"wght"/.test(fs.readFileSync("src/app/admin/admin-ui.css","utf8")),"Admin não pode forçar um peso único (apaga a hierarquia)");
console.log("ok pesos tipográficos: escala única sem extra-negrito");
// Fonte declarada é fonte carregada: nada de pedir uma letra que nunca chega ao aparelho.
a(/import "@fontsource-variable\/plus-jakarta-sans";/.test(fs.readFileSync("src/app/layout.tsx","utf8"))&&/body\{font-family:var\(--font-ui\)/.test(g)&&!/Poppins/.test(g),"cliente e Admin usam a fonte que o Site de fato carrega");
console.log("ok fonte única carregada");
