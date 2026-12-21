# Mapa de convergência Site (Claude) × engenharia ONE/GPT — 21/12/2026

Objetivo: preparar a integração futura por domínio **sem incorporar** a branch `engineering/one-absolute-intelligence-gold` à PR #188 (decisão do Guardian). Preserva commits, SHAs e contratos originais; não é nova engenharia documental.

## Referências (SHAs verificados em 21/12)
- `main` do Site: `9bea23c` (+ PR #188 em `976e6ca`, rascunho).
- Branch GPT: HEAD `33cc1a5` (ONE V20-R4); 43 commits à frente e 11 atrás da `main`; 98 arquivos (scripts 27, `src/lib` 21+, `src/lib/integration/server` 10, `src/lib/one` 8, camadas de UI 13).
- Junção experimental (descartada, nada persistido): sem conflito de texto, tipos limpos, 3 testes ok. **Não certifica compatibilidade semântica.**

## Mapa por domínio
| Domínio | Só na branch GPT | Só na linha Claude/main | Equivalente / sobreposição | Risco | Integração futura |
|---|---|---|---|---|---|
| Bão/Assist: contexto comercial, recomendações proporcionais, "falta p/ frete grátis" | `src/lib/one/*`, `dflAssistRecommendations`, `useAutomaticAssistPresence` | DFL Assist atual (`DFLAssist*`, `smartCart`) | Recomendação e presença do Assist | Médio (UI) | Domínio 1: Bão, depois da homologação independente |
| Autoridade de catálogo/preço (snapshot publicado, invalidação atômica) | `publicCatalogSnapshot`, `publicSeoCatalog`, `commercialRevisionFence` | Centro HML, seed sintético, regras HML | `publicCatalogSnapshot` existe nas duas linhas (arquivo alterado em ambas) | **Alto** | Domínio 2, com revisão de contrato |
| Pedido/integração/Pix/outbox | `contracts`, `orderEvents`, `outboxRepository`, `pixConfirmation`, revisão comercial com reserva | Contrato do Entregas (tracking) já em main | Contratos de pedido | **Alto — contratos sensíveis** | Domínio 3, só com Guardian + executor do Entregas |
| Identificação HML, versão, Centro, contingência de pedidos, horário oficial padrão | — | PR #188 | — | Baixo | Ficam na PR #188 |
| Mensageria | `src/lib/messaging` (1 arquivo) | — | — | Baixo | Domínio 4 |
Dependências compartilhadas a vigiar: `vercel.json` (branch GPT desliga deploy da própria branch), `firestore.indexes.json` e regras (não alteradas por ela).

## Estratégia
Integrar por domínio, na ordem 1→4, cada um com teste de contrato e homologação do Muse; nada de merge em bloco. Não reimplementar na PR #188 o que já existe na branch GPT.

## Decisões comerciais já autorizadas e estado no código (inspeção)
- **Horário:** autoridade configurável já existe (`storeSchedule`, Admin com dias/exceções/modos). Padrão atualizado para qui–dom 18h–23h, seg–qua fechado (só ponto de partida, editável). Legado `openingHours.ts` (horários fixos contraditórios, sem nenhum uso) removido. Teste: `test-site-horario-autoridade-unica.cjs`.
- **Cupons / BEMVINDO10 (implementado nesta rodada):** módulo único `src/lib/couponPolicy.ts` decide elegibilidade e valor. O servidor (`api/orders`) aplica DENTRO da transação do pedido: conta obrigatória para primeira compra, histórico de pedidos (pedidos sintéticos de HML não contam), marcador `Usuarios/{uid}/CupomUsos/{CÓDIGO}`, contador `usos` no cupom, desconto só sobre itens elegíveis (carrinho misto) e `couponSnapshot` no pedido (valores históricos preservados). Prévia: `api/coupons/quote` (mesma política); o checkout só a consulta para cupons com regras avançadas — cupons antigos calculam exatamente como antes (teste de paridade). Admin (`CouponsAdmin`): "Só primeira compra", "Vale também em itens promocionais", limite total e por cliente. **Item promocional** = preço "de" maior que o atual, categoria `promocoes` ou preço de upsell (sem outra definição inventada). **Para valer o BEMVINDO10:** no Admin, abrir o cupom, marcar "Só primeira compra" e desmarcar "Vale também em itens promocionais" (dado de configuração; o código não altera o cupom real). Primeira compra = nenhum pedido anterior de qualquer status (cancelado conta — conservador; decisão reversível). Não verificado: concorrência contra um Firestore real (proteção vem do travamento da transação; sem teste de emulador ainda) e o aviso "BEMVINDO10 disponível" do carrinho (`CartPromotionInsight`): não mostra valor e manda validar no checkout, mas escolhe o cupom pelo subtotal cheio; o checkout é a autoridade.
- **Plataformas e canais:** não verificado ainda no código (disponibilidade por plataforma e central de canais no Admin).
- **Duplicidade R$ 64,99:** resolvida pelo proprietário no Admin; não verificada por mim no dado de produção.
