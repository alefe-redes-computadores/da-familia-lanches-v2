# Laboratório operacional (loja aberta/fechada em qualquer dia e hora)

Permite reproduzir, só em emulador, o estado da loja para testar jornada, checkout e acompanhamento sem depender do horário real. **Não muda o horário real, não abre a operação, não cria pedido/pagamento/mensagem real e não enfraquece a validação do servidor** (o servidor continua lendo `settings/loja` e usando a mesma regra `evaluateStoreStatus`).

Cenários (`scenarios.cjs`): aberta-regular, fechada-regular, excecao-fechada, excecao-aberta, aberta-manual, fechada-manual, manutencao, somente-retirada. Cada um é montado em relação ao instante da execução, então o resultado esperado é o mesmo a qualquer hora.

Uso (mesmo emulador do `tools/admin-local`):
```
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/operational-lab/seed-scenario.cjs aberta-regular
```
O script recusa rodar se o destino não for emulador local. Prova automática (sem emulador, roda no CI): `scripts/test-site-laboratorio-operacional.cjs`.

Limites honestos: é simulação em emulador; não prova integração real em homologação isolada nem homologação física. Pagamentos reais não existem no laboratório; o pagamento fictício segue o fluxo do emulador.
