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

## Adendo A02 — abertura e fluidez (Site)
Medição local em navegador, celular simulado (processador 4x mais lento, rede 4G lenta), mediana de 5. Não é medição em aparelho real.

| Tela | Primeiro desenho | Conteúdo principal | Travada somada | Antes → depois |
|---|---|---|---|---|
| Início, frio | 1,04 s | 1,75 s | 0,33 s | sem mudança |
| Início, quente | 0,28 s | 0,39 s | 0,31 s | sem mudança |
| Admin, frio | 0,82 → 0,81 s | 4,08 → 4,08 s | 0,25 → 0,24 s | tempo igual |
| Admin, quente | 0,32 → 0,31 s | 1,04 → 1,03 s | 0,23 → 0,24 s | tempo igual |

**Corrigido:** o Admin abria com um esqueleto genérico, trocado pela abertura da marca e depois pela tela. Agora é uma abertura só, sem repetir a animação. É ganho de estabilidade visual, **não de velocidade**.

**Testado e descartado:** adiar a biblioteca do banco na tela inicial mudou menos de 7% (dentro da variação).

**Achados sem correção nesta rodada**
- Admin frio: cerca de 500 a 630 KB de código antes do login; dividir a página do painel é reforma grande, com pouco ganho para quem já está logado.
- Início: o horário da loja aparece por volta de 4,7 s (frio), porque espera a biblioteca do banco (um quarto do código). Trazer do servidor acrescentaria uma chamada sem cache por visita.
- App Android do Admin: a tela de abertura nativa não está configurada (fundo preto, depois o navegador). Exige gerar um novo APK e testar em aparelho; não foi alterado.
- App do Entregas: fora deste repositório.
