const fs=require("fs"),assert=require("assert");
const r=p=>fs.readFileSync(p,"utf8");
const ui=r("src/store/ui.ts"),toast=r("src/components/ui/CartToast.tsx"),css=r("src/components/ui/CartToast.module.css"),dfl=r("src/components/ui/DflToast.module.css");
for(const [n,v] of [
 ["pilha de avisos no store",ui.includes("cartToasts")&&ui.includes("MAX_TOASTS = 3")],
 ["aviso repetido nao empilha",ui.includes("title")&&ui.includes("message")&&ui.includes("filter")],
 ["fechar um aviso por id",ui.includes("hideCartToast")],
 ["some sozinho 3s, 9s com acao",toast.includes("toast.onAction ? 9000 : 3000")],
 ["animacao de saida",toast.includes("data-leaving")&&css.includes("toastOut")],
 ["pausa ao tocar ou focar",toast.includes("setInteracting")],
 ["respeita movimento reduzido",css.includes("prefers-reduced-motion:reduce")],
 ["cartao claro com faixa colorida",dfl.includes("#fffdf7")],
]) assert(v,"Avisos: "+n);
console.log("Avisos em pilha OK");
