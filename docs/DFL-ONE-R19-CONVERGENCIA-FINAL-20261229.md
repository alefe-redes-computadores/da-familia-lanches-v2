# R19 — Convergência final Site × Entregas (29/12/2026)

Mandato: "Final Bilateral Convergence". Sem merge, produção ou mensagens reais. Nada aqui é certificação hospedada.

## Versões
- HML do Site no ar: `296d0c89e238` (retorno: `dpl_6E8faK1cy63k2VXFbJRo6hb4q2XK`, `453d875ace59`).
- HML do Entregas no ar: `7b9500eb3405`.
- Próxima candidata do Site: `8d57d1e` (checks 13/13), ainda não publicada.

## Configuração da HML do Site (só homologação)
Qualquer variável `DFL_BOT_*` ligada bloqueia a carga de cenários do `/hml` (proteção mantida, sem mudança). As três criadas nesta rodada foram desligadas (`false`/`0`). Em `8d57d1e`, somente na compilação de homologação, o Site aceita a confirmação de Pix assinada do Entregas e envia o aceite, como já fazia na confirmação pelo Admin.

| Variável | Situação |
| --- | --- |
| `DFL_SITE_PIX_INFORMED_EVENT_ENABLED` | ligada: "chave copiada" e "já paguei" ao Entregas |
| `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED`, `DFL_BOT_PIX_SYNC_ENABLED`, `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` | desligadas |
| `DFL_SITE_CASH_PIX_V1_ENABLED` | ausente: troca de dinheiro para Pix não é certificável |

Porta da carga conferida em laboratório com os nomes e valores acima: liberada. No ambiente publicado só se confirma entrando no `/hml` com a conta do proprietário ou de teste.

## Os três estados do Pix
| Estado | O que grava | Marca pago? |
| --- | --- | --- |
| Copiar chave | `pixKeyCopiedAt`, evento `order.pix_key_copied` | não |
| Já paguei | `pixPaymentInformedAt`, evento `order.pix_payment_informed` | não |
| Confirmação da loja | `isPaid`, `dflPixConfirmationAt`, evento `order.payment_confirmed` | sim |

Proteção: `scripts/test-site-pix-aviso-entregas.cjs` (os dois primeiros) e os testes de confirmação Pix existentes.

## Linha do tempo
Laboratório do par com o aceite ligado: "Aceito" confirmado e "Pronto" como etapa atual. O "Pronto" em branco do pedido de teste era pedido sem essa marcação. Falta repetir no par publicado.

## Pendente antes da Muse
- Entregas: emitir a confirmação de Pix na homologação sem a variável que recusa o acesso; laboratório contra `8d57d1e`.
- Publicação única na HML do Site; `/hml` pronto no ambiente publicado; par hospedado (Pix, D01–D05, linha do tempo).
- Ícone do Pix em retirada na HML. V04 e V05 comparadas só por descrição; V24 só por código.
- Mandatos anteriores sem encerramento: R16-S04/S06/S07/S09; R17 (identidade instalada; cancelamento 1013 e preço 84,99 × 79,98 não reproduzidos); telas e APIs sem teste; padronização de formulários e janelas (R19); aparelho físico; homologação independente.
