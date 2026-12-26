// Design DNA ONE: sem redundância. Dentro do carrinho aberto, o aviso "adicionado → Ver carrinho" não aparece.
const fs=require('fs'),assert=require('assert');
const t=fs.readFileSync('src/components/ui/CartToast.tsx','utf8');
assert(/placement === "cart" \? allToasts\.filter\(\(toast\) => !\/\^Ver \(sacola\|carrinho\)\$\/\.test\(toast\.actionLabel \?\? ""\)\) : allToasts/.test(t),'carrinho aberto não repete o atalho Ver carrinho');
assert(/placement === "global" \? !activeModal && !assistOpen : activeModal === placement/.test(t),'visibilidade por posição preservada');
assert(/Desfazer|aria-live="polite"/.test(t)||/aria-live="polite"/.test(t),'região de aviso acessível preservada');
console.log('OK aviso redundante removido dentro do carrinho');
