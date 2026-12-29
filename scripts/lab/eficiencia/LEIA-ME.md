# Bancada de consumo e de invalidação do cache

Só emuladores e pedidos fictícios. Simula a borda da Vercel (validade e purga por etiqueta). Não roda no CI; o gate do CI é `scripts/test-site-eficiencia-borda.cjs`.

1. Numa pasta temporária, tenha uma cópia compilada de cada versão (`npx next build`), em subpastas com o nome dela. Para compilar, exporte `NEXT_PUBLIC_FIREBASE_API_KEY=demo-key`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-cpu`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-cpu.firebaseapp.com` e `NEXT_PUBLIC_FIREBASE_APP_ID=1:1:web:1`.
2. Exporte `LAB_ROOT=<pasta>`, `LAB_BUILDS=main,hotfix`, `GOOGLE_CLOUD_PROJECT=demo-cpu`, `DFL_INTEGRATION_WORKER_SECRET=lab-worker-secret` e `VERCEL_GIT_COMMIT_SHA=laboratorio000`.
3. Consumo: `firebase emulators:exec --config scripts/lab/eficiencia/firebase.json --only auth,firestore --project demo-cpu "node scripts/lab/eficiencia/bancada.cjs"`.
4. Invalidação: o mesmo, com `LAB_MODE=fn` (ex.: `LAB_BUILDS=hotfix,cand`).

Antes de rodar, a porta 3222 precisa estar livre (um servidor antigo responderia no lugar do novo).

## Resultados de 29/12/2026
`resultados-20261229.jsonl`: carga de 1 h, mediana de 3, `main` = site oficial 9bea23c, `hotfix` = correção separada. Invalidação: 10 conferências aprovadas em `hotfix` e na candidata da PR 188 (preço, checkout, pausa, reativação, adicional, campanha, gravação direta, falha da purga, loja fechada, cardápio servido da borda).
