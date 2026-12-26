# Laboratório de concorrência de cupons (Firestore Emulator, projeto demo)

Prova que o cupom (primeira compra, limite global, limite por cliente, idempotência, reprocessamento) não é excedido sob pedidos simultâneos. Usa o código real do servidor (`couponPolicy.ts` + `couponTransaction.ts`). Não toca nada real.

```
mkdir /tmp/coupon-lab && cd /tmp/coupon-lab && npm init -y && npm i firebase-tools@13
echo '{"firestore":{},"emulators":{"firestore":{"port":8189},"ui":{"enabled":false},"singleProjectMode":true}}' > firebase.json
REPO_DIR=<repo> npx firebase emulators:exec --only firestore --project demo-dfl-coupons "node <repo>/tools/coupon-emulator-lab/coupon-concurrency.cjs"
```
Resultado esperado: `COUPON_CONCURRENCY_OK`. Fora do CI (baixa o emulador). Limite honesto: o emulador não é a produção; a contenção real pode abortar mais transações (o laboratório trata "aborted" como infraestrutura e reprocessa, nunca como aprovação).
