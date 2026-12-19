# Painel local com dados de mentira

Serve para ver o painel (admin) renderizado sem tocar em produção e sem dados de clientes reais.

1. `npm i --no-save firebase-tools@13` (fora do projeto, ex.: numa pasta temporária) e, nesta pasta, `firebase emulators:start --only auth,firestore --project da-familia-lanches` (usa `firebase.json` e `rules.txt` daqui).
2. `node tools/admin-local/seed.cjs` — cria 5 pedidos fictícios e um usuário de teste (e-mail liberado só no emulador).
3. `NEXT_PUBLIC_DFL_EMULATOR=1 npx next build` e depois `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches npx next start -p 3111`.
4. `node tools/admin-local/admin-shot.cjs saida.png` — entra no painel (Pixel 7) e tira a captura.

Em produção `NEXT_PUBLIC_DFL_EMULATOR` não existe: o site nunca se conecta ao emulador.
