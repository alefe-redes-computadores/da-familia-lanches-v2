# R18 — intervenção causal no Site (29/12/2026, UTC)

Base testada pelo Muse: `fa3608b67457`. **Nada aqui está publicado, na homologação ou na produção.**

| Item | Causa | Correção | Prova |
|---|---|---|---|
| P0-01 Pix | O servidor só gravava o momento quando vinha válido; a tela exigia, o contrato não | Compra nova em Pix sem `antecipado`/`entrega` é recusada (`PAYMENT_PIX_MOMENT_REQUIRED`) antes de gravar; repetição de pedido já gravado continua recuperada | POST real em memória: ausente e inválido recusados sem documento; os dois válidos gravados |
| P0-01 legado | "Pix pendente" sem dizer que faltava a escolha | Admin mostra "sem momento informado" e "Registrar Pix na entrega"; nada é presumido nem migrado | Tipos e testes |
| P0-02 painel | `tracking.state: 'off'` fixo no código | Estado pela configuração real (desligado, incompleto, ligado) e envio ao Entregas com contagem da fila; só leitura, sem segredo | Teste do portão da HML |
| P1-03 cupom | A vitrine filtrava só "ativo" e lia datas com outra regra | Mesma conversão de datas do checkout; futuro, vencido e sem valor não saem; a borda não passa da próxima virada | Teste com fuso, data legada, limites |

## O que não foi feito
- Jornada nova Site → Entregas na HML (mesmo ID, evento, confirmação de recebimento): exige publicar e entrar nas duas homologações.
- Onde o `HMLFUTURO` apareceu para o Muse não foi informado; a correção fecha a API pública. O Admin continua mostrando o cupom futuro, rotulado.
- Invalidação da borda em homologação para preço, disponibilidade, campanhas e loja: não conferida nesta intervenção.
- Pedidos `HML-10xx` são gravados direto e nunca vão ao Entregas: a prova bilateral usa pedido novo pelo checkout.
- "Pix pendente vira pago na baixa" é do Entregas; o Site não muda essa regra.

## Para o Muse, depois de publicado
1. Pedido novo pelo Site com Pix (antecipado, e outro na entrega), inclusive retirada. Sem escolher, o pedido não segue.
2. `/hml`: conferir "Acompanhamento" e "Envio ao Entregas"; a fila deve subir em "enviados" após o pedido.
3. Anotar o código do pedido e conferir o mesmo código no Entregas. Se não chegar, registrar os números da fila.
4. Com `HMLFUTURO` e `HMLEXPIRADO` na vitrine configurada, nenhum dos dois aparece na sacola ou no Bão.
