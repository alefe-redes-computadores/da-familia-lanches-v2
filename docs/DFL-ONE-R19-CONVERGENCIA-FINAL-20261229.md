# R19 — Convergência final Site × Entregas (29/12/2026)

Mandato: "Final Bilateral Convergence". Sem merge, produção ou mensagens reais. Nada aqui é certificação hospedada.

## Versões
- HML do Site no ar: `296d0c89e238` (retorno: `dpl_6E8faK1cy63k2VXFbJRo6hb4q2XK`, `453d875ace59`).
- HML do Entregas no ar: `7b9500eb3405`.
- Próxima candidata do Site: `fe9f63d` (checks 11/11), ainda não publicada.

## Configuração da HML do Site (variáveis, só homologação)
| Variável | Situação | Para quê |
| --- | --- | --- |
| `DFL_SITE_PIX_INFORMED_EVENT_ENABLED` | criada, já na `296d0c89` | aviso "já paguei" |
| `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED` | criada, vale na próxima publicação | confirmação de Pix sincronizada |
| `DFL_BOT_PIX_SYNC_ENABLED` | criada, vale na próxima publicação | aceitar confirmação vinda do Entregas |
| `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` | criada, vale na próxima publicação | levar o aceite (linha do tempo) |

Sem provedor de mensagem na HML (nenhuma chave de envio; saída do servidor por lista). `DFL_BOT_PIX_COPIED_ENABLED` e `DFL_SITE_CASH_PIX_V1_ENABLED` seguem desligadas: a troca de dinheiro para Pix pelo Entregas não é certificável nesta candidata.

## Os três estados do Pix
| Estado | O que grava | Marca pago? |
| --- | --- | --- |
| Copiar chave | `pixKeyCopiedAt`, evento `order.pix_key_copied` | não |
| Já paguei | `pixPaymentInformedAt`, evento `order.pix_payment_informed` | não |
| Confirmação da loja | `isPaid`, `dflPixConfirmationAt`, evento `order.payment_confirmed` | sim |

Proteção: `scripts/test-site-pix-aviso-entregas.cjs` (os dois primeiros) e os testes de confirmação Pix existentes.

## Linha do tempo
"Aceito" sem registro: causa provável é a falta de `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` na HML. "Pronto": em verificação com o Entregas. Não exercitado = não certificado.

## Pendente antes da Muse
- Laboratório do par com `fe9f63d` e as variáveis acima (pedido ao executor do Entregas).
- Publicação única na HML do Site e certificação hospedada do par (Pix, D01–D05, linha do tempo).
- Painel do Pix em retirada: conferir na HML o ícone (sacola, não moto).
- V04 e V05 comparadas só por descrição (imagens não recebidas). V24 comparada por código, sem cartão "Personalizar com o Bão".
- Mandatos anteriores sem encerramento: R16-S04/S06/S07/S09, R17 (identidade instalada, cancelamento 1013 não reproduzido, preço 84,99 × 79,98 não reproduzido), cobertura de telas/APIs sem teste, padronização de formulários e janelas (R19), aparelho físico.
