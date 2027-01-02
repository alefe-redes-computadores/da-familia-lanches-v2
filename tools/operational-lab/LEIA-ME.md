# Laboratório operacional (loja aberta/fechada em qualquer dia e hora)

Permite reproduzir, só em emulador, o estado da loja para testar jornada, checkout e acompanhamento sem depender do horário real. **Não muda o horário real, não abre a operação, não cria pedido/pagamento/mensagem real e não enfraquece a validação do servidor** (o servidor continua lendo `settings/loja` e usando a mesma regra `evaluateStoreStatus`).

Cenários (`scenarios.cjs`): aberta-regular, fechada-regular, excecao-fechada, excecao-aberta, aberta-manual, fechada-manual, manutencao, somente-retirada. Cada um é montado em relação ao instante da execução, então o resultado esperado é o mesmo a qualquer hora.

Uso (mesmo emulador do `tools/admin-local`):
```
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/operational-lab/seed-scenario.cjs aberta-regular
```
O script recusa rodar se o destino não for emulador local. Prova automática (sem emulador, roda no CI): `scripts/test-site-laboratorio-operacional.cjs`.

Limites honestos: é simulação em emulador; não prova integração real em homologação isolada nem homologação física. Pagamentos reais não existem no laboratório; o pagamento fictício segue o fluxo do emulador.

## Jornada de compra e taxas por bairro (22/12/2026)

`seed-entrega.cjs` grava taxas **fictícias** (Centro R$ 5, Jardim Quebec R$ 8, Bairro Exemplo R$ 12) só no emulador. `jornada.cjs <cenario> [opções]` percorre a compra no navegador contra o Site local:

- `--modo=entrega` (bairro, rua, número; confere taxa e total com entrega) ou retirada (padrão);
- `--pagamento=pix|cartao|dinheiro` (pagamento fictício, sem cobrança real);
- `--largura=320|360|390|412` e `--teclado` (janela baixa simulando teclado aberto; confere que "Continuar" continua alcançável e que não há rolagem horizontal);
- `--rastreio` (abre "Acompanhar meu pedido" e confere que a referência aparece em Meus pedidos).

Cupons: concorrência provada em `tools/coupon-emulator-lab` (`COUPON_CONCURRENCY_OK`). **Ainda não coberto:** cliente autenticado (login Google no emulador de autenticação) e fidelidade. Não é homologação real.

`--rastreio` também mede a geometria renderizada do acompanhamento (etapas na mesma linha, dentro do cartão, sem corte nem sobreposição) e falha o laboratório se algo estiver fora do padrão. Capturas: defina `LAB_SHOTS=<pasta>` para salvar PNGs do passo 1, passo 2, resultado e rastreio.
