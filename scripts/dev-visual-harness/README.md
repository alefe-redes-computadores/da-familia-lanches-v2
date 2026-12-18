# Harness visual (so desenvolvimento; NAO e gate de CI)

Renderiza telas do admin com dados ficticios num Chromium (viewport 390 px) e salva PNG, para conferir mudancas de layout sem login.
Rode na raiz do repo, com `RUNNER_TEMP` apontando para uma pasta que tenha `dfl-platform-browser/node_modules` (esbuild + playwright) e `NODE_PATH=$PWD/node_modules:$(npm root -g)`.

- `node scripts/dev-visual-harness/catalog.cjs <pasta-saida>`: Cardapio (lista, filtros, editor de produto).
- `node scripts/dev-visual-harness/panel.cjs <NomeDoComponente> <pasta-saida>`: qualquer `src/components/admin/<Nome>.tsx` com Firestore simulado e vazio (fidelidade media: o tema escuro depende do CSS global do admin; confirme com print real antes de decidir).
- `ST="Em Produção" [TE=pickup] OUT=<pasta> node scripts/dev-visual-harness/ordercard-states.cjs`: cartao de pedido da fila em cada estado (copia do harness do gate guardian-xxxviii; so o OrderCard e fiel).
