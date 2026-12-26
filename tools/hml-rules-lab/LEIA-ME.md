# Laboratório das regras do Firestore (HML) — emulador, projeto demo

Prova que `firestore.rules` mantém os acessos legítimos e nega o resto. Não toca nada real.

```
mkdir /tmp/rules-lab && cd /tmp/rules-lab && npm init -y
npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
cp <repo>/firestore.rules <repo>/tools/hml-rules-lab/rules-test.cjs .
echo '{"firestore":{"rules":"firestore.rules"},"emulators":{"firestore":{"port":8187},"ui":{"enabled":false},"singleProjectMode":true}}' > firebase.json
npx firebase emulators:exec --only firestore --project demo-dfl-hml "node rules-test.cjs"
```
Resultado esperado: `RULES_OK 36` com `firestore.rules` e `RULES_OK 57` (mais 11 casos cumulativos) com `RULES_FILE=firestore.hml.rules`. Fora do CI (baixa o emulador); rodar antes de pedir publicação de regras.
