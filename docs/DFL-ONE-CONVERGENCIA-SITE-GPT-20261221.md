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

## Rodada 21/12 (noite) — verificação individual da branch GPT antes de implementar

Conferido módulo a módulo em `engineering/one-absolute-intelligence-gold` (HEAD `33cc1a5`) **antes** de tocar o assunto no Site:

| Assunto | Na branch GPT | Decisão no Site |
|---|---|---|
| Edição contextual do carrinho, "E pra beber?", meta de frete grátis, recomendações proporcionais | **Já existe**: `one/commercialContextHelp.ts`, `smartCart.ts`, `commercialRecommendations.ts`, `dflAssistRecommendations.ts`, `cartCatalogReconciliation.ts`, testes `one-commercial-*` | **Não reconstruído.** Fica para a convergência controlada posterior. |
| Horário, exceções e feriados | Só acrescenta `hasPublishedStoreAuthority` (resposta pública exige dado publicado) | Autoridade única já completa no Site (`storeSchedule.ts` + Admin com exceções/feriados); apenas ampliei o teste (feriado, dia especial, modos manuais, fuso, próxima abertura). `hasPublishedStoreAuthority` entra na convergência. |
| Busca (plural, apelidos, "sem X") | Não altera `catalogSearch*` | Implementado no Site (lacuna independente). |
| Central de canais oficiais / Bão Voice / página 404 | Não existem | Implementados no Site (lacunas independentes). |
| Cupons (autoridade única, concorrência) | `commercialRevisionFence` e contratos de integração (sensíveis) | Implementado no Site; **ponto de atenção da convergência:** `couponTransaction.ts` e `commercialRevisionFence` não foram cruzados. |

### Absorção das referências (estado honesto)
- **Caderno visual (82 pp, 81 capturas):** lido o índice temático integral (texto) e a classificação por faixa. Quase tudo é Entregas (cartão de entrega, rotas, acerto, motoboy, tracking, estoque) — pertence ao outro executor; para o Site só valem as faixas "Padrão permanente", "Fundação e saneamento (busca, autocorreção)" e "Autoridade de design". **As imagens individuais dessas faixas não foram vistas uma a uma.**
- **Entregas & Ligeiro (25 pp) e Adendo E01 R2 (40 pp):** texto lido (requisitos E01–E10 e EN06/EN07): nenhuma exigência nova para o Site; mantêm-se as proteções (integração Site/VPS, sem duplicar emissor de mensagens, sem inventar ETA/confirmação financeira).
- **Bão (48 pp):** páginas 1–20 lidas antes; páginas 21–48 são capturas sem texto. Vistas 30 das ~60 capturas mais recentes do conjunto (jornada, 404, busca sem resultado, composição "E pra beber, uai?", Meu Bão, memória local/nuvem, Bão Voice). Convertido em código: busca vazia, 404, Bão Voice, canais. **Não vistas:** o restante das 120 capturas do Bão, as 81 de "Screenshots" e as 20 de "Correções Entregas".

## Convergência acelerada (21/12, noite) — incorporação seletiva da branch GPT
Autorizada pelo dono apenas para módulos **independentes**, preservando autoria (`git cherry-pick -x`, cada commit mantém o autor e o hash de origem) e contratos. **Não houve merge integral** e nada transacional foi trazido.

**Incorporado na PR #188 (18 commits):** decisão contextual (`one/contextDecision`), índice de relações e busca negativa do cardápio (`catalogKnowledge` + adaptador), busca relacional integrada à busca existente da Home (sem alternativa insegura), assistência automática silenciosa, evidência única de bebida em combo (carrinho, recomendações e Admin), benefício de entrega/estimativa no carrinho e frete no checkout, complementos proporcionais, Bão com fatos de loja confirmados e feriados explícitos, portão de contratos isolados.
**Ajustes de convivência (sem enfraquecer nada):** a busca da Home mantém o título "Uai, cadê esse trem?" para termos sem resultado e usa a mensagem de composição da GPT quando a busca é relacional; 3 testes antigos que verificavam o texto do código anterior passaram a verificar a mesma regra nos módulos únicos novos (bebida do combo, benefício de entrega) — a regra foi preservada e agora é exercida por código real.
**Deliberadamente NÃO incorporado (conv. controlada):** eventos/outbox/relay de pedidos, recibos, `commercialRevisionFence`, revisão de pedido no Admin, invalidação de autoridade do catálogo, posições de rastreio, projeção financeira, `b5da01b` (conflita com a correção de carregamento abaixo; reavaliar com o dono do tema) e `54a4c3b`/`33cc1a5` (tocam rota de pedidos e checkout).
**Evidência:** `tsc` limpo; 6 suítes `one-*.test.mjs` verdes; 3 suítes do Site que a GPT também alterou verdes; r245 e r249 continuam falhando só localmente (passam no CI).

## Autoridade dos dados no carregamento (Muse HML-06)
Causa confirmada em laboratório local (Pixel 7, catálogo atrasado): durante o carregamento aparecia o catálogo local de reserva — 45 preços provisórios, ordem diferente e ofertas que mudavam depois. Agora `products` fica vazio até o cardápio confirmado chegar; só o esqueleto aparece, e as reservas de campanha/ofertas pulsam como esqueleto. Teste `test-site-catalogo-autoridade-carregamento.cjs` (registrado no CI). O selo "Sugestão da casa" deixou de ser cortado em 360px. Observação: o selo compacto "FECHADO" no cabeçalho reduzido é a forma curta do mesmo estado (o texto completo "Abre quinta às 18:00" continua no cabeçalho cheio e para leitores de tela).

## Bão — mapa de convergência (preservar / evoluir / absorver / substituir / aguardar)
Referência: caderno "DFL Site & Bão" (S07, BAO-D10…D49), capturas conceituais do Bão e módulos GPT. **Há um só assistente**: o `DFLAssist` existente evolui para o Bão; não foi criado segundo assistente (teste `test-site-bao-experiencia-hub.cjs`).

| Parte | Decisão | Onde |
|---|---|---|
| Janela, foco, rolagem, `assistOpen`, convite/aviso silencioso | **Preservar** | `DFLAssist`, `useAutomaticAssistPresence` (GPT) |
| Motor de recomendação (pessoas, orçamento, combos, exclusões, "sem X") e catálogo só confirmado | **Preservar** (+ `confirmedProducts` da GPT: reserva estática nunca é recomendada como confirmada) | `dflAssistRecommendations`, `useCatalog` |
| Ajuda de pedido/pagamento/horário/fatos da loja | **Preservar** (GPT `businessHelp`, `contextDecision`) | `DFLAssistOffers`, `HelpDesk` |
| Voz do Bão (sem repetir, neutra em avisos) | **Preservar** | `baoVoice` |
| Casca visual (claro/legado) | **Evoluída** para dark premium Bão: cabeçalho "Que bão ter você por aqui!", tokens, ajuda e guia no tema | `DFLAssist.module.css` |
| "Continue sua compra" (sacola) | **Novo**, só contagem real de itens | `DFLAssist.tsx` |
| Dois blocos de ajuda ("Ajuda e passo a passo" + "Outras ações") | **Absorvidos** em "Mais ajuda" | `DFLAssist.tsx` |
| Pedido de sempre / "Meu Bão" (memória e preferências, aprendizado controlado pelo cliente) | **Aguardando** contratos: histórico de pedidos, consentimento e armazenamento de preferências | não iniciado |
| Comunicação multicanal e "Bão te conta" (acompanhamento com eventos) | **Aguardando** (eventos/outbox/relay em HOLD de convergência controlada) | isolado |
| Comparar opções por menor preço/favoritos (BAO-D46) | **Próximo**: usa o motor já existente (ordenação) com a hierarquia visual da referência | — |
Nota: a revisão visual do Bão foi feita com laboratório local (360 px): hub, sugestões, filtros, ajuda, pedido e guia. A comparação com as referências foi por composição e hierarquia (as capturas são conceituais e ilustrativas, sem valores reais).

## Bão — conversa contínua (reconstrução da apresentação, inteligência preservada)

A interface antiga do assistente (formulário de pessoas/orçamento/filtros, ajuda em caixa separada, tema claro com remendo escuro) foi **substituída** por uma conversa única. Os motores validados foram **preservados e ligados** à nova apresentação, sem reescrevê-los:

| Capacidade | Origem (preservada) | Uso no Bão |
|---|---|---|
| Intenção (pessoas, orçamento, combos, exclusões) | `dflAssistRecommendations.extractDFLIntent` | lida pela memória da conversa (`baoConversation.mergeBaoTurn`) |
| Recomendação proporcional | `recommendDFLProducts` + catálogo **confirmado** | 1 opção principal, “ver mais” sob demanda |
| Bebida realmente incluída | GPT `catalogDrinkPresence` + `bundleEvidence` | filtro “com bebida” só com componente confirmado |
| Continuidade do carrinho | `selectSmartCartSuggestions` + GPT `selectContextDecision` | uma única sugestão proativa (continuidade antes de economia) |
| Benefício de entrega | GPT `projectDeliveryBenefit` | “quanto falta para entrega grátis?” — sempre estimativa, nunca valor inventado |
| Fatos da loja / feriados | GPT `resolveBusinessHelp` | ajuda dentro da conversa |
| Voz | `baoVoice` sobre o seletor `chooseVoiceVariant` do GPT | **um só motor**; frase escolhida por acontecimento, crítico/aviso sempre neutro |

**Continuidade validada** (`test-site-bao-continuidade.cjs`, motor real): pessoas/orçamento preservados entre perguntas; “e com bebida?”, “mais baratas” não viram ingrediente; ingrediente novo troca o anterior e “e com…” continua o assunto; restrições se acumulam; sem resultado, o Bão oferece **tirar um item** sem perder o resto; ajuda no meio da conversa não apaga o contexto.

**Defeitos de apresentação corrigidos:** cabeçalho e campo fixos (só o corpo rola, nada se sobrepõe); tema único escuro com contraste ≥ 4,5:1; texto do campo sem corte; 4 atalhos (antes 6); aviso do WhatsApp só quando o cliente abre “Falar com a equipe”; foto indisponível não deixa quadro vazio (o cartão se reorganiza); avisos de catálogo valem só para a pergunta atual.

**Testes atualizados com justificativa** (a finalidade — nunca criar pedido, só catálogo confirmado, produto abre pelo catálogo, ajuda com ação real, estado indisponível honesto — foi mantida): `test-cx-assist-browser.cjs` (cenários agora em conversa, + continuidade), `test-site-r102-preopening.cjs` (orçamento por chip único, sem faixa de presets), `test-site-bao-voice.cjs` (voz usa o seletor ONE), `test-site-bao-experiencia-hub.cjs`.
Não incorporado (aguarda decisão/HOLD): contratos de pedido/pagamento, cerca de revisão comercial, eventos/outbox de integração, recibos, invalidação de autoridade do catálogo, persistência de rastreio, projeção financeira.

### Bão — inteligência comercial e composição conversacional (rodada seguinte)

- **Proporcionalidade (BAO-R01):** a linguagem do progresso de entrega grátis segue o percentual real da meta publicada: “Falta pouco” só a partir de 80%; abaixo disso “Faltam R$ X” ou “Ainda faltam R$ X”, com barra de progresso (R$ atual → meta). A sugestão proativa só aparece a partir de 60% da meta.
- **Diagnóstico (BAO-R02):** sem resultado, o Bão testa cada critério sozinho contra o cardápio publicado e só aponta o que realmente impede (um critério, uma combinação, ou nada que o cardápio atenda), oferecendo tirar exatamente isso.
- **Continuidade (BAO-R03):** cada fala é classificada como recomeço, intenção nova, refinamento ou mudança de preferência. Intenção nova começa limpa (só as pessoas ficam) e o Bão avisa o que deixou de lado; “pode ter X” desfaz “sem X”.
- **Economia (BAO-R04):** compara a sacola, a meta e complementos relevantes do carrinho (módulo único do carrinho) que sozinhos fechariam a diferença; com taxa confirmada compara custo do item × taxa; sem taxa confirmada diz que depende do bairro e não promete economia. Nenhum complemento que não feche a diferença é vendido como solução.
- **Apresentação:** cabeçalho compacto (“Seu assistente de compras”), sacola com quantidade e valor, fala do cliente à direita, respostas naturais (card só para produto), ações como chips proporcionais, “Ajuda” e “Nova conversa” agrupadas discretamente acima do campo fixo, sem links sublinhados.

### Bão — ingredientes, pedido/pagamento e revisão final dos commits GPT `54a4c3b` e `33cc1a5` (22/12/2026)

**Ingredientes (consulta ≠ restrição).** `parseBaoIngredientQuestion` separa *pergunta* ("tem bacon no X-Burger?", "dá pra tirar a cebola…?", "quais lanches têm bacon?") de *restrição* ("sem bacon") e de *pedido* ("quero lanche com bacon"). A pergunta consulta o índice de relações do GPT (`catalogKnowledge` + adaptador, via `useCatalog({withRelations:true})`) e **não altera** o contexto já pedido. Só afirma o que o cardápio confirma (ingrediente estruturado, adicional elegível, retirada explícita); adicional nunca vira "leva"; falta de dado nunca vira "não tem". Linguagem natural, aviso de alergia uma única vez por conversa.

**Pedido e pagamento na conversa.** `baoOrderStatus`: só pedidos da própria conta logada (`useCustomerOrders`, lidos somente depois da primeira pergunta), só se confirmados pelo servidor. Pix só aparece como pago quando o pedido registra; sem conta/sem confirmação o Bão explica a limitação e leva a Meus Pedidos. Nunca inventa previsão de entrega.

**Revisão dos commits GPT** (cherry-pick -x, sem merge integral):
- `54a4c3b` — incorporado: `commercialContextHelp`, `cartCatalogReconciliation` (autoridade única do carrinho, usada pelo `CartModal`), `checkoutPaymentMethods`, `getConfirmedCommercialSettings`, `selectBenefitTopUpProducts`, recomendação proporcional por pessoas (quantidade × preço) e fatos de loja ampliados, com testes isolados. **Isolado (contrato crítico):** `api/orders/route.ts` e `CheckoutModal.tsx`; a camada do Bão do GPT foi substituída pela conversa atual (um só assistente).
- `33cc1a5` — incorporado: auditoria de componentes iguais com valores diferentes, rótulo/data canônicos de campanha, `/p/[code]` sem oferta com catálogo degradado. **Isolado (persistência de rastreio):** `campaign-event/route.ts`.
- Teste dc07/dc08 mesclado preservando o contrato de cupom atual.

**r245 e r249 — divergência local × CI (demonstrada).** Em CI o repositório irmão do Entregas não existe; localmente existe. r245 procurava só `~/projects/dfl-entregas` e, fora do CI, lançava erro (passa com `DFL_ENTREGAS_REPO` ou `CI=true`: 174 verificações com o Entregas real, 156 só com o fixture). r249 comparava o recebedor real com `SITE_LEGACY_ORDER_SCHEMA_MAX = 2`, mas o próprio Site já publica `orderSchemaVersion: 3` e o recebedor real aceita até 3, bloqueando campos por unidade. Teste atualizado (sem afrouxar: agora prova v3 plano aceito, v3 com campos por unidade rejeitado, v4 rejeitado, flag de produção desligada).

### Padrões permanentes do Bão (proteções reutilizáveis) — 22/12/2026

- **Linguagem:** texto de pessoa, sem termo interno. `scripts/test-site-bao-linguagem.cjs` (no workflow de proteção) varre os textos do Bão e reprova "composição publicada", "sem confirmação no cardápio", "não prova que…", "payload", "fallback", "autoridade", "contrato", "evidência" etc.
- **Aviso de alergia:** uma única vez por conversa, em letra pequena, na primeira resposta que o exige.
- **Ação pela intenção:** perguntou se dá para retirar/adicionar ingrediente → "Personalizar lanche/combo" (card com foto quando existe, ícone Lucide quando não); perguntou se leva → "Ver lanche"; dúvida sobre um item → "Ver ingredientes".
- **Tipografia/CSS do Bão:** fonte mínima 12 px, sem `!important`, sem sublinhado, ícones Lucide (mesmo teste).
- **customer-browser:** falha comprovada como ambiental. O check usava `ubuntu-latest` (agora 26.04) e quebrava em `playwright install --with-deps chromium` ("Playwright does not support chromium on ubuntu26.04-x64"), antes de qualquer teste; o mesmo teste (`test-customer-experience-browser.cjs`) passa localmente em 390/412/430. Fixado em `ubuntu-24.04`, a imagem dos demais laboratórios de navegador.
- **Varredura transversal de vazamento de terminologia:** superfícies públicas (components/app, exceto Admin) sem termos internos nos textos; os painéis técnicos do Admin (orçamento de leituras, laboratórios de homologação) são intencionais.

**Investigação "o Bão não confirma se o X-Frango leva bacon" (22/12/2026).** A limitação não está na lógica: no catálogo público real, 37 de 47 produtos têm lista estruturada de ingredientes, mas **nenhum campo declara a lista como completa** e **nenhum item publica regra de retirada de ingrediente** (`removableIngredients` vazio nos 47). Por isso o módulo de relações do GPT só afirma presença (nunca ausência) e a retirada não é confirmável hoje. Melhoria feita no Bão: quando não dá para afirmar, ele mostra o que o cardápio informa do item ("X leva: pão, filé de frango, queijo. Bacon não aparece nessa lista, mas ela pode não estar completa"), em vez de só dizer "não consegui". **Decisão do dono/Admin (não minha):** marcar a lista de ingredientes como completa por produto e publicar as retiradas permitidas para o Bão poder confirmar ausência e retirada.

**Cartões do Bão (revisão visual 22/12):** um só componente de linha de produto (foto ou ícone Lucide, nome, preço, uma ação) para ver, personalizar e listas; a informação nunca se repete entre frase, selo e legenda (só aparece no cartão o que é novo, como o preço do adicional); respostas sobre item único filtram só aquele item; listas mostram 3 e abrem o restante sob demanda.

**Retirada de ingrediente — autoridade única (22/12/2026).** O Bão não tem cadastro paralelo: lê o mesmo catálogo publicado que vitrine, carrinho e Admin (`removableIngredients`, que o Admin grava e valida contra a lista de ingredientes). Se o produto tem a retirada cadastrada: "Dá sim! X pode sair sem Y. É só combinar na observação do item." Se não tem (hoje, todos os 47 do catálogo real): "Não há retirada de Y cadastrada para X. Você ainda pode pedir na observação do item, e a equipe confere.", com o atalho "Deixar observação" (a observação é o caminho que o item realmente oferece; o item não tem tela própria de retirada). Alterar um produto no Admin reflete no Bão sem reprogramar respostas. Teste: `test-site-bao-linguagem` (autoridade única, sem tabela própria).

## Autoridade do catálogo, continuidade do Bão e varredura visual (22/12/2026)

**Autoridade inteligente do catálogo (sem catálogo paralelo).** Os campos de sempre (`detailsItems`, `removableIngredients`, adicionais elegíveis) continuam sendo a única fonte. O novo `src/lib/catalogCompleteness.ts` só *lê* esses campos e classifica cada lanche: ingredientes informados ou faltando, retirada definida ou não (bebidas e combos não se aplicam: a composição vem dos lanches do combo). O Admin ganhou o painel **Ingredientes e retiradas** (progresso e filtros "Sem ingredientes" e "Sem retirada" na Revisão rápida) e a **definição de retiradas por ingrediente em lote**: o dono marca "Cebola", "Tomate"… uma vez e vale em todos os lanches que os têm (soma às retiradas existentes, nunca apaga), com prévia e cópia de segurança pela ação `standardizeProducts` que já existia, validada de novo no servidor. **Nada é marcado sozinho**, e configurar os 47 produtos não é condição para nada: sem retirada definida, o Bão manda o cliente deixar o recado na observação do item.

**Estados que o Bão distingue** (todos lidos do mesmo cadastro): ingrediente confirmado; adicional disponível (com preço); retirada permitida; retirada não definida (o cliente é orientado pela observação, sem ouvir falar em "cadastro"); ingrediente que o item não lista (mostra a lista e avisa que pode estar incompleta); item sem lista (não afirma nem nega). A ausência de informação nunca vira "não tem".

**Continuidade Bão → item → sacola.** O Bão fecha ao abrir um item; a conversa agora fica em memória da página (`src/store/baoSession.ts`, sem disco nem servidor, some em "Nova conversa"). Abrir o item pelo Bão usa `openProductFromAssist`: ao fechar ou adicionar, o cliente volta à mesma conversa, e o Bão confirma em uma linha o que entrou na sacola (só se mudou). O pedido feito na conversa segue para o item pelo mecanismo que já existe: "sem cebola" vira o recado do item e "adicionar bacon" já vem como 1 porção escolhida, com os limites e preços de adicionais de sempre; o cliente vê e ajusta. Não existe segundo mecanismo de personalização e o Bão nunca adiciona à sacola.

**Varredura visual transversal.** Rotas públicas (home, termos, privacidade, atualizações, acompanhar, preferências de e-mail) e menu/produto/sacola em 320, 360, 390 e 412 px: sem rolagem lateral e sem texto abaixo de 12 px. Painel do Admin e lote: 320, 390 e 768 px, alvo de toque de 44 px ou mais, sem estouro, prévia e erro de servidor visíveis. Testes novos: `test-site-bao-retorno` e `test-site-catalogo-completude` (workflow de vendas) e `test-site-catalogo-completude-browser` (laboratório hermético, check obrigatório `platform-browser`).

**Limites declarados.** O painel foi validado isolado (dados de laboratório) e por tipos; não foi aberto com login real de Admin. O Bão não afirma ausência até existir um campo de lista completa aprovado pelo dono. Quantidade pedida na conversa ("2 X-Burger") ainda não é lida: a quantidade é escolhida no item.

## Fechamento residual do catálogo e da experiência (22/12/2026)

**Lote de retiradas só nos campos pertinentes.** O lote deixou de usar a padronização (que regravava o produto inteiro). Nova ação `setProductRemovals`: dentro de uma transação, lê o produto no momento da gravação, soma as retiradas pedidas às que já existem, valida contra a lista de ingredientes atual e atualiza **apenas** `removableIngredients` (e limpa "sem retirada", que não convive com retirada). Preço, foto, disponibilidade e qualquer edição simultânea ficam como estão. Repetir o lote não muda nada e não cria cópia vazia.

**Restauração protegida.** Cada lote guarda, por produto, o antes e o depois só do campo de retiradas; restaurar devolve apenas quem continua exatamente como o lote deixou e informa quantos foram editados depois e ficaram como estão. A padronização passou a registrar a marca de gravação de cada produto; a restauração só desfaz quem ainda tem essa marca. Backup antigo, sem marcas, não é restaurado às cegas (mensagem explica; restauração produto a produto pelo editor).

**Declarações explícitas do dono, nunca automáticas.** Dois campos opcionais por produto (`ingredientsComplete`, `noRemovalsAllowed`), gravados por `setProductComposition` ou pelo editor do produto. Só valem para lanche com lista de ingredientes; "sem retirada" não convive com retirada definida; editar a lista de ingredientes derruba a confirmação de lista completa (ela era da lista anterior). O Admin ganhou a confirmação por lanche e três medidores (ingredientes informados, listas confirmadas, retiradas decididas). Três estados distintos de retirada: **retirada definida**, **sem retirada (decidido)** e **a definir**.

**Bão com os novos estados.** Ausência de ingrediente só é afirmada em lista declarada completa ("Não, o X não leva bacon."); sem declaração continua "pode não estar completa". "Sem retirada" decidido responde "sai como está no cardápio" (sem mandar deixar recado); retirada não decidida continua levando à observação do item. O mecanismo de relações do GPT recebe a lista de produtos com lista completa (`completeCompositionIds`), sem alteração do motor.

**Quantidade na conversa.** "2 X-Burger", "quero dois X-Burger sem cebola": quando o nome aponta para um único item, o Bão separa o item e leva quantidade e recado para o item pelo mecanismo existente; não adiciona nada à sacola. Texto como "Para 2 pessoas" ou "50 reais" não é lido como pedido. **Adicional ambíguo** ("Bacon" e "Bacon duplo") nunca é escolhido sozinho.

**Menu.** O visitante não vê mais "Entrar" duplicado (já existe "Entrar com Google" logo acima), o aviso de horário não se repete quando o horário está a confirmar e o último atalho ímpar ocupa a linha inteira. Testes novos: `test-site-catalogo-retiradas-servidor` (servidor com Firestore simulado: edição simultânea, restauração, composição, lista alterada) e ampliações de `test-site-catalogo-completude(-browser)`, `test-site-bao-continuidade`, `test-site-bao-retorno` e `test-cx-assist-browser`.

**Não feito (por ordem do dono).** Homologação no HML real com dados fictícios fica para depois; nenhuma campanha, cupom ou regra comercial foi ativada; sem merge, publicação ou troca da candidata HML.

## Maturidade visual sistêmica e identidade Bão (22/12/2026)

**Correção de processo.** O passo novo que registrei no fluxo de proteção continha dois-pontos no nome e quebrou o arquivo: o "Sales Critical" não rodou no commit `b4b2dcf` e eu havia tratado o CI como verde. Corrigido; passa a ser regra conferir pelo **nome** que o check obrigatório existe e concluiu (check ausente ou pulado não é aprovado). Os testes do fluxo foram rodados localmente por inteiro.

**Identidade única.** "DFL Assist" saiu de todo texto de cliente (botão do cabeçalho, atalho flutuante, menu, apresentação, rótulos de acessibilidade, botão "Perguntar ao Bão" da busca sem resultado); ícone do robô legado substituído pelo do Bão. Mantidos por compatibilidade apenas identificadores internos (`DFLAssist*.tsx`, evento `dfl:assist-open`). Teste novo `test-site-bao-identidade.cjs` varre `src` e falha se o nome antigo voltar.

**Menu.** Cartões grandes e blocos soltos viraram um único padrão de linhas compactas (ícone, nome, apoio); o Bão é a ação em destaque dos atalhos; sem repetição de "Entrar".

**Personalizar item.** Cabeçalho amarelo pesado trocado por cabeçalho claro e discreto (`ModalBase tone="light"`, reutilizável); o nome do item aparece uma vez, no corpo; controles de adicionais com círculo visível menor e área de toque de 44 px; "Ver todos os adicionais" como ação de texto; o ícone externo sem finalidade deu lugar à ação nomeada "Página completa".

**Cardápio.** A área vazia entre categorias e ofertas era a reserva do aviso de horário (existe para evitar pulo de layout) que não era devolvida quando a confirmação do horário demorava; agora ela é devolvida após 2,5 s.

**Admin, ingredientes e retiradas.** Lista plana (sem caixa por linha), caixas de marcação próprias, busca de lanche quando há mais de 6, situação por lanche em linguagem simples (lista confirmada ou aguardando; retiradas configuradas, sem retirada ou não configuradas) e texto de apoio curto.

**Testes legados.** Pins que fixavam o desenho antigo foram atualizados com a mesma finalidade funcional (`test-cx-first-impression`, `test-campaign-banner-reserve`, `test-customer-experience-browser`, `test-site-r10-assist`, `test-site-catalogo-completude`).

## Convergência controlada da jornada de checkout e laboratório operacional (22/12/2026)

**Método.** Comparei a branch GPT (`engineering/one-absolute-intelligence-gold`, `33cc1a5`) com a base comum (`e480dae`): 98 arquivos alterados; filtrei os que tocam carrinho, checkout, pedido, pagamento, entrega, cupom, fidelidade, rastreio e integração. Cada arquivo foi comparado com o estado atual da linha do Site (`IGUAL` = já integrado). Nenhum merge integral; só incorporação seletiva de trechos.

| Item da jornada | Situação | Detalhe |
|---|---|---|
| Benefício de entrega (`one/deliveryBenefit`, "falta p/ frete grátis"), contexto comercial, recomendações, `smartCart`, `cartCatalogReconciliation`, lista de pagamentos (`checkoutPaymentMethods`), conhecimento de catálogo | **Já integrado** | Arquivos idênticos ao da GPT; o checkout já usava `projectDeliveryBenefit`. |
| Recuperação segura do carrinho após pedido confirmado (`clearRecoveredCheckoutCart` + contrato `one-checkout-recovery`) | **Incorporado nesta rodada** | Só consome o carrinho do mesmo recibo, mesma sessão e mesmo instantâneo; o teste da GPT entrou no CI isolado. |
| Lista única de formas de pagamento no checkout; recarregar catálogo público quando o preço/cardápio mudou | **Incorporado nesta rodada** | Sem novo meio de pagamento (mesmos 3); sem regra comercial nova. |
| Revisão comercial de pedido pelo Admin (`admin/orders/revise`, `commercialRevisionFence`, `revisionCatalog`), recibos (`receiptIntegrity`), eventos/outbox/relay, `pixConfirmation`, projeção financeira, `trackingPositionRevision`, `orderCatalogAuthority` | **Exclusivo da GPT — isolado** | Contratos críticos de pedido/pagamento/integração. Continuam fora até a convergência controlada com o Entregas (mudam persistência e eventos). |
| Rastreio no navegador (`test-one-tracking-browser`), `ActiveOrderBanner`/`OrdersModal`/`deliveryTracking` alterados | **Parcial / sobreposição** | Dependem do contrato de posição do Entregas; a interface do Site já foi modernizada por outra linha; avaliar junto com o Entregas. |
| Cupom: concorrência e autoridade única | **Sobreposição** | Implementado no Site e testado no laboratório de cupons; a cerca de revisão da GPT fica para a convergência controlada. |
| Fidelidade, regras de cancelamento/primeira compra, BEMVINDO10, Natal | **Depende do dono** | Decisões comerciais; nada foi ativado. |

**Checkout — modernização.** "Agendar para mais tarde" deixou de ser caixa amarela e virou link discreto (só aparece com a loja aberta); "Precisa de ajuda?" virou linha discreta sem caixa; os avisos do pedido viraram lista plana (sem caixa dentro de caixa); a ajuda do bairro não se repete; aviso de manutenção aparece uma vez só. Teste novo: `test-site-checkout-convergencia.cjs`. O teste de navegador dos avisos (`test-dfl-checkout-notices-browser`) foi atualizado porque a montagem do trecho passou a depender da lista única de pagamentos (importação do rótulo); a verificação funcional (3 avisos, 44 px, sem estouro de 320 a 768) permaneceu.

**Laboratório operacional independente do horário.** `tools/operational-lab/` (ver `LEIA-ME.md`): `scenarios.cjs` (8 cenários determinísticos relativos a um "agora" fixo: aberta/fechada regular, exceção aberta/fechada, aberta/fechada manual, manutenção, somente retirada), `seed-scenario.cjs` (grava `settings/loja` **só no emulador**; recusa qualquer outro destino) e `jornada.cjs` (compra do visitante até o PIX fictício, ou o bloqueio esperado). A regra de horário continua sendo a única autoridade (`evaluateStoreStatus`); a validação do servidor em `/api/orders` não foi tocada; nenhum código de produção referencia o laboratório. Teste de proteção: `test-site-laboratorio-operacional.cjs`.

**Evidência (nível emulador, não é homologação real).** Jornada de visitante com retirada e PIX fictício concluída em `aberta-regular`, `aberta-manual`, `excecao-aberta` e `somente-retirada` (tela "Pedido recebido"); `fechada-regular`, `excecao-fechada` e `fechada-manual` levam ao agendamento (sem botão de confirmar imediato); `manutencao` bloqueia na sacola com um único aviso.

**Resíduos honestos.** Entrega com taxa por bairro, cupom, cartão/dinheiro, cliente logado, fidelidade e rastreio ainda não têm jornada automatizada no laboratório; não houve login real no Admin; os contratos críticos da GPT seguem isolados; 10 testes antigos fora do CI (r14, r27, r30, r34, r35, r36, r37, r235, r250, v88-r3) já falhavam antes desta rodada e continuam na varredura pendente.

**Rodada de composição do checkout (22/12, adendos "Checkout Experience" e "Absolute Design Intelligence").** Revisão do pedido virou uma superfície única: resumo do recebimento, itens e cupom em linhas simples (sem cartão por bloco), títulos em frase normal, sem etiqueta em caixa alta nem frase repetida ("Confira produtos…"), cartão "Tudo pronto" só aparece quando há algo a corrigir. "Telefone para contato" ficou separado do consentimento (os avisos são escolhidos no fim). Em manutenção o visitante vê um único aviso e o botão da sacola passa a "Pedidos indisponíveis no momento" (desabilitado); o atendimento especial na sacola nasce recolhido e mais baixo, com as plataformas sob demanda. O laboratório (`jornada.cjs manutencao`) agora verifica ação bloqueada + aviso único. A determinação "Inteligência de composição" foi incorporada ao `AGENTS.md` (sem duplicar). **Ainda não feito:** jornadas automatizadas de entrega com taxa por bairro, cupom, cartão/dinheiro, cliente logado, rastreio e teclado aberto; revisão visual da etapa 1 com endereço de entrega e do atendimento especial no cardápio/checkout.

## Rodada estrutural (22/12/2026) — componentes compartilhados e rastreabilidade desenho → implementação

Por que: o bloco anterior (`a483510`) simplificou o checkout com ajustes pontuais. Esta rodada troca a estrutura pela fonte.

| Origem | Implementação | Onde |
| --- | --- | --- |
| Desenho "Finalizar pedido" etapa 1 (Entrega/Retirada, "Agendar", Seus dados, Endereço, taxa e total fixos) | `DflStepper`, `DflSegmented` (ícones Lucide), `DflRow` ("Receber assim que estiver pronto · Agendar"), `DflSection`, `DflField`, rodapé único `DflFooterBar` com taxa, total e Continuar | `src/components/ui/form/*`, `CheckoutModal.tsx` |
| Desenho "Onde vamos entregar?" (Bairro, Rua, Número/Complemento, "Adicionar referência", observação recolhida, mapa) | campos compartilhados; referência e observação como linhas que expandem; "Buscar CEP" como ação do título; prévia duplicada do endereço removida | `CheckoutModal.tsx` |
| Desenho "Revise seu pedido" (pagamento em blocos Pix/Cartão/Dinheiro, "Avisos do pedido — WhatsApp selecionado", Confirmar pedido) | blocos de pagamento com ícone; avisos recolhíveis com o resumo na própria linha; total + Confirmar no rodapé; ajuda e voltar acima do rodapé | `CheckoutModal.tsx` |
| Desenho "Acompanhamento de pedidos" (cartão claro, status com ícone, etapas, Ver detalhes, última atualização) | `OrdersModal` claro e plano, mesmo cartão para convidado e logado; `TrackingLinkEntry` e `LinkedGuestOrders` claros | `OrdersModal.*`, `tracking/TrackingLinkEntry.*`, `LinkedGuestOrders.*` |

CSS: `OrdersModal.module.css` foi reescrito do zero (de 124 linhas em camadas escuras para um arquivo consolidado e claro) e `CheckoutModal.module.css` perdeu 223 regras sem uso. Proteção permanente: `scripts/test-site-estrutura-compartilhada.cjs` (primitivas, uso real, sem regras mortas em excesso, fonte mínima 12px, sem superfície escura em Meus pedidos).

Testes legados atualizados com justificativa: `r14`, `r233 quebec/street-guard`, `r34`, `r35 (conversion e one-touch)`, `r55`, `checkout-simplificado`, `checkout-convergencia`, `test-dfl-checkout-notices-browser` (fixture usa o bloco real, avisos recolhidos, total no rodapé). Mantidas as garantias: telefone de contato distinto do consentimento, avisos só do pedido, confirmação independente dos canais, dica do próximo campo só após começar a preencher, helper do bairro único.

Ainda pendente (honesto): mesma consolidação de campos para Fidelidade, Conta e Admin (consumir `DflForm`); varredura de superfícies que ainda declaram CSS escuro próprio (`CustomerPushPreference`, `OrderSuccessModal`); 76 testes legados tratados por relevância.

### Certificação visual efetiva (acompanhamento, 22/12/2026)
Defeito apontado pelo Guardian na captura anterior: cinco etapas quebravam em duas linhas e o conector passava do cartão. Causa: grade fixa de 4 colunas. Correção: colunas por número de etapas, rótulos curtos ("Preparo", "A caminho"), sem quebra no meio da palavra e, abaixo de 340 px, etapas só como pontos (o título do status já diz a etapa; rótulos seguem acessíveis). Cartão de convidado e de conta usam a mesma estrutura. Proteção: o laboratório (`tools/operational-lab/jornada.cjs --rastreio`) mede a geometria renderizada (mesma linha, dentro do cartão, sem corte/sobreposição) e foi verificado em 320, 360, 390 e 412 px; capturas inspecionadas visualmente contra o desenho aprovado. Pendente equivalente: a página pública de rastreio (`TrackingExperience`) ainda é escura e vertical, e `OrderCard` do layout tem estilo próprio; entram na próxima rodada de consolidação.

### Autodiagnóstico de execução (22/12/2026, resumo)
- Limitador real: método. Cada rodada tratava a tela apontada; a estrutura visual (CSS escuro em camadas, cartões aninhados, caixa alta) ficava em módulos não apontados. Corrigido: começar pela fonte compartilhada (`DflForm`), reescrever módulos inteiros (`OrdersModal`, `OrderSuccessModal`, `TrackingLinkEntry`, `LinkedGuestOrders`) e medir a geometria renderizada no laboratório.
- Testes legados: condicionavam decisões só quando fixavam classe/estrutura; foram atualizados na mesma entrega. Falhas antigas fora do CI (r65, r264, v16 e outras) existem também na `main` e seguem no inventário proporcional.
- Sem impedimento de ferramenta/autoridade. Limite honesto: o laboratório usa emulador (sem login Google real) e o CI só valida o que está registrado.
- Patrimônio GPT: checkout já idêntico/incorporado; contratos críticos isolados até convergência coordenada com o Entregas.
- Próxima transformação transversal: `TrackingExperience` (página pública escura), `OrderCard`, `CartModal`, `ProductDetailsModal`, fidelidade e conta consumindo `DflForm` e o mesmo cartão claro.

## Bão — ecossistema de inteligência comercial (22/12/2026)
Patrimônio reaproveitado (sem reconstruir): `baoConversation` (contexto da conversa e refinamento), `baoOrderStatus` (status e pagamento dentro do chat), `baoVoice`, `dflAssistGuidance/Recommendations/Offers/HelpDesk` (ajuda e recomendações), `pixCustomerPolicy` (autoridade do pagamento). Não há motor novo.

Primeira manifestação contextual entregue (determinística, `src/lib/baoMoments.ts`): Pix pendente. (1) O convite de instalação do app espera enquanto houver Pix a pagar (confirmação do pedido, início e convidado); (2) o banner de pedido em andamento mostra "Falta só o Pix · Já pagou? A equipe vai conferir o pagamento."; (3) o convite virou "Uma dica do Bão" em superfície limpa. Teste comportamental no CI (`test-site-bao-momentos`).

Mapa de manifestações (estado real): busca sem resultado (já oferece "Perguntar ao Bão", falta destaque proporcional); loja fechada (aviso existente, falta ação "explorar o cardápio" contextual); sacola/checkout (guiados por regras existentes; sem sugestões que interrompam); pagamentos e acompanhamento (linha Pix pendente entregue; status no chat já existe); fidelidade, notificações, conta, Admin, relatórios e mensagens de WhatsApp: levantamento pendente, aproveitando o conhecimento compartilhado sem novos disparos. Pendências reais: laboratório de atualização diante de mudança de catálogo/preço, isolamento de permissões por cliente em cada manifestação, integração Entregas (contratos GPT isolados aguardam convergência coordenada).

## Sucessão controlada do executor (22/12/2026) — aprendizados metodológicos (checkpoint operacional SUPERADO: ver "Reconciliação de retomada 28/12/2026")
**Estado exato:** PR #188 (rascunho, não mergear), branch `claude/dazzling-brown-nhjuyu`, HEAD `a64742a` (remoto idêntico, árvore limpa). Candidata HML hospedada continua `ba41cdc` (não substituída; HML só com `[hml]` no commit). Sem publicação, merge, APK ou disparo real.

**Checks (nomes, por SHA):** `129d7ae` — Sales Critical, next-build, platform-browser, phone-and-types, contract, customer-browser: sucesso. `a64742a` — Sales Critical, next-build, platform-browser, phone-and-types: sucesso; **contract e customer-browser não rodaram** (filtro de caminho; não contam como aprovados; conferir antes de qualquer merge). handler-regression e postgres-fence: pulados (≠ aprovados).

**Entregue (estrutural):** primitivas `src/components/ui/form/DflForm`; checkout 2 etapas; Meus pedidos, confirmação Pix, entrada de rastreio, pedidos de convidado, convite PWA, rastreio público (`/acompanhar`), fidelidade, conta, carrossel de ofertas (161 regras sobrepostas → 1 bloco), chat do Bão e nudge/convite (tokens `--bao-*`, tema claro), login da sacola discreto. Bão determinístico: `src/lib/baoMoments.ts` (Pix pendente segura o convite de instalação; linha "Falta só o Pix"). Testes novos no CI: `test-site-estrutura-compartilhada`, `test-site-bao-momentos`, `test-site-bao-catalogo-vivo`.

**Pendências reais (ordem sugerida):** (1) `OrderCard` e fluxos do Admin: reconstrução estrutural (77 KB de CSS em camadas; até aqui só títulos); (2) personalização do produto (`ProductDetailsModal`) e controles de quantidade/adicionais conforme protótipo; (3) Bão nativo na sacola, fidelidade, notificações, relatórios e mensagens (hoje só Pix pendente, catálogo vivo, busca vazia, 404 mineira); (4) loja fechada com ação contextual; (5) mineirice do Bão nos textos restantes; (6) reconciliar com o relatório de descoberta do Muse (ainda não recebido); (7) ~76 testes legados fora do CI: tratar por relevância (falhas já na `main`: r65, r264, v16, r260, r51, r12, r13, r251, r290, r33, r77, admin-v80, msg-m3, r37-admin-design).

**GPT:** incorporado por reaproveitamento de `baoConversation/baoOrderStatus/dflAssist*/pixCustomerPolicy`. NÃO integrado e isolado até convergência coordenada com o Entregas: contratos críticos de pedido/pagamento, cerca de revisão comercial, eventos/outbox/relay, recibos, invalidação de autoridade do catálogo, persistência de rastreio, projeção financeira. Sem merge integral de `origin/engineering/one-absolute-intelligence-gold` (`33cc1a5`).

**Referências:** protótipos e capturas do dono estão no histórico da conversa e nas pastas de upload da sessão (não versionadas); rastreabilidade desenho→implementação na seção "Rodada estrutural" deste documento; regras em `AGENTS.md`; capturas do laboratório (dados fictícios, emulador) em `$SCRATCH/shots*` — não são homologação.

**Limitações metodológicas do executor anterior (não reproduzir):** (a) critério de "maduro" era "sem overflow + testes verdes" — insuficiente; comparar cada tela com a referência e medir geometria; (b) preservou telas "razoáveis" e reportou "não refiz/só tipografia" mesmo autorizado; (c) tratou aprovação anterior (Admin escuro, chat escuro) como congelamento; (d) criou primitivas e as aplicou só a parte das telas; (e) relatórios longos competindo com trabalho estrutural; (f) não renderizou os fluxos internos do Admin antes de decidir. Estes pontos descrevem falhas de método, não critérios de qualidade a herdar.

**Retomada (comandos):** `git fetch origin claude/dazzling-brown-nhjuyu && git checkout claude/dazzling-brown-nhjuyu`; `npx tsc --noEmit`; testes: `node scripts/<teste>.cjs` (lista em `.github/workflows/site-sales-protection.yml` e `r85-site-hermetic-lab.yml`; browser: `RUNNER_TEMP=<dir> NODE_PATH=$(npm root -g):$PWD/node_modules`). Laboratório: emulador `(cd tools/admin-local && firebase emulators:start --only auth,firestore --project da-familia-lanches)`; seeds `tools/operational-lab/seed-scenario.cjs aberta-regular` e catálogo; build `NEXT_PUBLIC_DFL_EMULATOR=1 npx next build`; servir com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches [DFL_SITE_TRACKING_ENABLED=1] npx next start -p 3111` (matar `next-server` antigo antes); jornada `node tools/operational-lab/jornada.cjs <cenário> --modo=entrega --rastreio`; Admin `node tools/admin-local/seed.cjs && node tools/admin-local/admin-shot.cjs out.png`. CI por SHA: `gh api repos/alefe-redes-computadores/da-familia-lanches-v2/commits/<sha>/check-runs?per_page=100`. Antes de commitar: restaurar PNGs de evidência (`git checkout -- live-health-evidence platform-browser-evidence`), `git diff --cached --check`, `git add docs scripts src tools AGENTS.md .github`.

## Convergência dos contratos críticos (22/12/2026, adendo "Controlled GPT Convergence")

Trazidos da `engineering/one-absolute-intelligence-gold` por `cherry-pick -x` (sem merge integral): `7533ab4`, `f92a387`, `9b385d7`, `24b30f7`, `d77f8aa`, `2f4388a`, `2fc37a2`, `80d6957`, `6e30f49`, `8c31ac7`, `d197563`, `a14a28a`, `87236a6`, `58596ce`, `6afb4e9`.

| Capacidade | Estado | Prova local |
|---|---|---|
| Revisão comercial de itens (painel → rota → fila) com reserva assinada no Entregas | incorporada | `test-one-admin-order-revision`; testemunha cruzada com a rota real da PR #33 do Entregas (banco dublê) |
| Recibo de evento ligado ao conteúdo; aceite da cozinha por revisão | incorporada | `test-one-order-roundtrip` |
| Relay exige recibo explícito do Entregas e renova a posse da fila | incorporada | `test-one-relay-recovery`; o Entregas de produção já devolve `ok/accepted/already_processed` + `x-dfl-event-id` (leitura de código) |
| Composição do combo gravada no pedido e usada no papel | incorporada | `test-one-receipt-composition` |
| Posição do rastreio por revisão autoritativa | incorporada | `test-one-tracking-browser` (navegador, 320 a 1280 px) |

Resoluções próprias desta linha (não voltar atrás): o cupom continua com a autoridade única (`couponTransaction`), que agora também informa as condições simples (`terms`) para a revisão; cupom com regra avançada fica sem condições e a revisão pede conferência. As telas do Bão e do acompanhamento mantêm o desenho atual, recebendo só os dados novos.

**Não trazido, com motivo:**
- `04256a6` (catálogo publicado como única fonte): **trazido depois** (22/12), com o cardápio de produção conferido pela rota pública (47 produtos cobrindo os 46 da reserva, todos com disponibilidade explícita). Consequência: ambiente sem catálogo publicado mostra vitrine vazia; a HML ganhou a ação "Carregar cardápio fictício".
- `adbf5fd` (projeção financeira): Finance permanece só como base proporcional.
- `abd7138`, `498f87b`, `6d2bd83`, `3dfd669` (telas): superados pelo desenho atual.

**Ordem de publicação:** o Entregas com `/api/integration/commercial-revision-fence` precisa estar publicado antes (ou junto) do Site. Sem ele, "Revisar itens" não altera nada e fica uma proposta pendente até o Entregas responder.

**Ainda não certificado:** Firestore/HTTP reais entre os dois sistemas (`test-one-real-tracking` do Entregas não foi executado) e homologação no aparelho.

## Estado em 22/12/2026 — canais, conta de teste HML e Bão administrativo

PR #188, sem merge, publicação ou troca da candidata HML.

- Feito: rotas próprias e central de canais, boas-vindas com cupom, resultados por origem, respostas para copiar, conta de teste no Admin só na HML, conferência de oferta, reconciliação BA01–BA28 (`docs/DFL-ONE-BAO-ADMIN-BA01-BA28-20261222.md`), ajustes de cabeçalho, horários, relatórios e Saúde.
- Depende do dono: link do iFood Premium; publicar `firestore.hml.rules` no projeto dfl-finance e liberar a conta do Muse em `/hml` após a próxima candidata; decisão do Natal; cupom BEMVINDO10 no Admin; vincular bebidas em Combo Apruma, Combo Bitela e 3 Trem + 1 Fanta.
- Depende de coordenação: Entregas publicar a rota de cerca de revisão comercial antes ou junto do Site; catálogo publicado já é a única fonte (conferido em 22/12; reconferir antes de publicar).
- Não feito: simulação de fidelidade, visão de cliente, histórico de mudanças com desfazer, ordem de atenção por risco, homologação física.

## Maturidade cumulativa (22/12/2026)

Feito e testado em laboratório sintético (não é homologação):
- Catálogo publicado como única fonte de preço e disponibilidade (`04256a6`).
- Ficha do cliente na janela do pedido e simulação de fidelidade (somente leitura, sobre os pedidos carregados; não é todo o histórico).
- Agendado com horário vencido sobe na fila logo depois dos pedidos novos.
- Histórico com desfazer para fidelidade, funcionamento e canais oficiais (servidor; cupons e catálogo ainda não entram; o botão rápido de abrir/fechar loja não registra).
- Defeitos vistos na renderização: botão Imprimir e aba Pagamento quebrando, título da janela colado na borda, marca repetida e horário longo na primeira dobra.

Falhas antigas classificadas: `test-fin01-bilateral` era regressão do arreio de teste nesta branch (corrigida); `r260` e `customer-experience-browser` esperavam comportamento superado (atualizados); contingência, worker de borda, seleção Android e resumo de auditoria só precisam do preparo que o GitHub faz (passam com ele); `test-dfl-edge-public-origin` exige acesso ao endereço da Vercel, bloqueado neste ambiente (não executado aqui).

Mapa B01–B19: recebido em 22/12 e reconciliado item a item em `docs/DFL-ONE-BAO-MOMENTOS-B01-B19-20261222.md`. Originais (mapa, BA01–BA28 e índice do caderno em PDF) em `docs/one/originais/`.

### Contrato com o Entregas (conferido em 22/12/2026, sem alterar o repositório do Entregas)
PR #33 (`claude/epic-fermat-is4y8s`, `400383e5`) já traz `/api/integration/commercial-revision-fence`. Rodado em cópia isolada, com o Site desta branch e Firestore Emulator: `test-one-revision-fence` PASSOU com o cliente real do Site; `test-one-real-tracking` passou as etapas Site↔Entregas (edição comercial, catálogo, ACK de revisão, trava contra saída, recusa e retomada). A última etapa, dos três aplicativos, pede a projeção financeira (`financeProjectionDev.ts`), que o Site não incorporou de propósito (Finance só como fundação): **não executada**. Falta publicar o PR #33 antes ou junto do Site.

### Próxima candidata HML (preparada, não publicada)
1. Publicar na HML o HEAD da PR #188 (commit marcado para a HML), só com autorização.
2. Publicar `firestore.hml.rules` no Firebase `dfl-finance` (ver `DFL-HML-ISOLAMENTO-CERTIFICACAO-20261221.md` §3.5).
3. No Centro (`/hml`): "Preparar dados" e "Carregar cardápio fictício" (sem o cardápio a vitrine fica vazia).
4. Liberar a conta de teste do Muse e revogar ao terminar.
5. Antes de produção: Entregas publicar `commercial-revision-fence` e reconferir o catálogo publicado.

## Fidelidade visual e desempenho do Site público (22/12/2026)
- Vitrine: topo claro com busca ampla, oferta com arte inteira, preço e "Escolher"; aviso de loja fechada em uma linha.
- Personalização: folha de estilo única; linha "Ver página do produto"; controles dos adicionais parados entre os estados (posição medida igual em 320, 360 e 412 px); rodapé sem repetir valor.
- Ficha do pedido (Admin): número uma só vez, junto do copiar; rodapé separado do conteúdo.
- Desempenho (laboratório sintético, 360 px, CPU 4x, 4G lento, mediana de 5): contra a `main`, maior conteúdo visível ~3,9 s x ~4,7 s; salto de tela 0,03 x 0,066; atividade com a página parada ~40 ms x ~1.600 ms a cada 10 s; tempo de bloqueio na abertura continua PIOR (~400 ms x ~300 ms), em aberto.
- Não certificado em aparelho físico nem na HML.

## Refinamento cumulativo do Guardian, G06 a G09 (22/12/2026)

- G06: histórico do Admin por cursor (`src/lib/server/adminHistory.ts`), sem teto e sem ler tudo; conferido em simulação com mudanças entre páginas e no emulador do Firestore.
- G07: escolhas de personalização por conta por 7 dias no aparelho, sem o texto do recado, apagadas ao sair; visitante só na aba.
- G08: fechamento do turno e serviços da loja numa composição só; desconhecido ou desatualizado nunca vira zero.
- G09: segunda passagem dos testes antigos e correção de revogação de acesso nas rotas do Admin (ver documento de governança de testes).
- Telas do cliente: etapas do checkout inteiras em 360 px, agendamento em aviso claro, login sem caixa alta.
- Pendências administrativas abertas: motivo e previsão de volta de item pausado, justificativa de oferta repetida, preço vizinho de adicionais, central de atenção ampliada, histórico completo do cliente, simulação de fidelidade, avisos por turno, desfazer em cupons e cardápio, buscas salvas, rascunho em todos os formulários. Revisão visual individual das telas de gestão restantes. Sem homologação física nem HML.

## Continuidade após o refinamento do agendamento (22/12/2026)

- Admin: textos sem jargão (com teste), motivo e volta de item pausado, desfazer a última mudança de cupom, silêncio dos lembretes até o dia seguinte, adicional parecido com outro preço, cardápio com a lista primeiro, menos redundância em Mensageria, Campanhas e Entregas.
- Entregas: o teste bilateral passa também contra a PR #33 em `066ce408` (leitura apenas, bancos simulados).
- Desempenho da página inicial, `main` x esta PR (laboratório, 360 px, CPU 4x, rede lenta, mediana de 9): maior conteúdo visível 4,58 s → 3,68 s; primeiro conteúdo 1,06 s → 0,94 s; salto de tela 0,066 → 0,030; script com a página parada 880 ms → 21 ms a cada 10 s. PIOROU: tempo de bloqueio 241 ms → 278 ms e JavaScript 376 KB → 387 KB.
- Em aberto: central de atenção ampliada, histórico completo do cliente, buscas salvas, rascunho em todos os formulários, desfazer no cardápio, revisão visual de Funcionamento, Canais e Experiência dos clientes, homologação em aparelho real.

## Candidata intermediária HML para descoberta do Muse (23/12/2026)
Autorizada pelo dono. Contém a PR #188 até este commit: cupons consolidados (CX33–CX36), títulos em frase normal, campanhas e impressão refinadas. É intermediária, não é certificação final. Manter estável durante a rodada; não publicar outra sem necessidade.

**Antes da rodada:** as regras `firestore.hml.rules` mudaram depois de `ba41cdc` (conta de teste). O dono publica no projeto `dfl-finance` e toca em "Liberar no Admin" em `/hml`; sem isso a conta de teste não entra no Admin. Seed/reset não se repetem sem os gates.

## Continuidade: maturidade visual transversal (23/12/2026)
Candidata HML para o Muse **congelada em `c885731`** (commits seguintes sem `[hml]`).

Feito depois dela: taxas e frete grátis no padrão aprovado; Loja e horários com uma só agenda; Fidelidade; escala única de pesos (500/600/700) para cliente e Admin e fim do peso forçado no Admin; seções recolhíveis por linha; Mensageria, Canais oficiais e Central de mídia sem caixas; busca com um campo só.

Descobertas em aberto: (1) o Site do cliente declara a fonte Poppins mas não a carrega, então cada aparelho usa a fonte do sistema (decidir entre carregar uma fonte, com custo de desempenho, ou assumir a do sistema); (2) Cardápio do Admin ainda tem caixas; Campanhas também (Relatórios e a identidade do Bão foram feitos); (4) desempenho (TBT/JS) sem correção comprovada.

## Nova candidata HML para o Muse (23/12/2026, autorizada pelo dono) [substitui c885731]
Atualização controlada somente da HML, com maturidade visual transversal, fonte única, Bão nas áreas do Admin e os itens da madrugada. Depois de publicada, **congelar durante a auditoria**. Merge e produção seguem condicionados à homologação e à autorização do dono.

### Passos do dono (uma vez, nesta ordem)
1. **Regras do banco de teste:** abrir [`firestore.hml.rules`](https://github.com/alefe-redes-computadores/da-familia-lanches-v2/blob/claude/dazzling-brown-nhjuyu/firestore.hml.rules), copiar o arquivo inteiro. Em console.firebase.google.com, projeto **dfl-finance** (nunca o da loja) → Firestore Database → Regras → substituir o texto e Publicar.
2. **Liberar a conta do Muse:** abrir `dfl-site-tracking-hml.vercel.app/hml`, entrar com a conta do dono, em "Contas de teste no Admin" conferir `musehomologacao@gmail.com` e tocar em **Liberar no Admin**.
3. **Acesso à página protegida (se a Vercel pedir):** projeto `dfl-site-tracking-hml` → Settings → Deployment Protection → Protection Bypass for Automation; entregar ao Muse por canal privado, nunca em chat ou documento.
4. Conferir que a faixa "HML" mostra o mesmo código da candidata publicada.

Para encerrar a rodada: em `/hml`, "Retirar acesso" da conta de teste.


## Reconciliação de retomada (28/12/2026) — ponto de retomada VIGENTE
Substitui o checkpoint operacional da sucessão de 22/12 (HEAD `ec4dcbf`/`a64742a`/candidata `ba41cdc`), mantido só como histórico e método. Os aprendizados metodológicos daquela seção continuam válidos.

**HEAD efetivo (verificado em 28/12 ~01h UTC):** PR #188 (rascunho, base `main`), branch `claude/dazzling-brown-nhjuyu`, remoto `71265079` ("D05: plano de ativação controlada só na HML e limites"), 444 commits depois de `ec4dcbf` (R15, D01–D05, desempenho, Bão composto, conferências das pranchas). **HML do Site publicada (Vercel, projeto `dfl-site-tracking-hml`):** `7cbecbda` (`dpl_4LKEDefbTHTZovZmpZHT4kVX7XJW`, READY); retorno `a928563` (`dpl_3EwbBeoa6maQ7KtRsYEvHgkrbQv6`) e `29f6ee2`. Commits posteriores à `7cbecbda` (conferência final, desempenho, D05) NÃO estão na HML. HML do Entregas informada em `cc5e2fe`. Merge, produção, migrations produtivas, BOT real e disparos reais em HOLD.

**Checks no HEAD `71265079`:** next-build, platform-browser, contract(se rodou), dependencies, public-media, independent-package, handler-regression, postgres-fence: sucesso. **Falharam: `phone-and-types` e `Sales Critical`** — causa comprovada e corrigida no commit seguinte: `dflAssistRecommendations` passou a importar `@/lib/sandwichServings` e dois testes que montam o módulo com importações explícitas (`test-cx-first-impression`, `test-site-r33-commerce-discovery`) não o previam (os testes foram atualizados mantendo a asserção; o módulo é puro). Também havia corrida no `test-guardian-xxxviii-admin-browser` (contava o checkbox antes de a tela atualizar; agora espera o estado real). Conferir os checks por nome no SHA publicado depois desta correção.

**Obrigações remanescentes (vindas dos registros do repositório e da memória, não deste executor):** homologação independente do Muse da candidata consolidada (HML só com autorização); ensaio D01–D05 entre as duas HML publicadas (par pronto, não executado) e ativação de `DFL_DELIVERY_FAILED_EMIT` só na HML do Entregas (a variável vale só após nova publicação do Entregas); BOT/WhatsApp real sem aferição; aparelho físico; publicar a candidata consolidada na HML quando o Álefe autorizar e a cota da Vercel permitir (402 por limite diário já ocorreu); aferição de desempenho (medição main × candidata em `docs/` do commit `7323123e`). Estado por frente: `docs/DFL-ONE-R15-81-REGISTROS-20261227.md`, `docs/DFL-ONE-R15-BILATERAL-20261227.md`, `docs/DFL-ONE-R15-RECONCILIACAO-29F6EE2-20261227.md`.

**Não repetir / não restaurar:** o carrossel claro, o chat do Bão claro, rastreio público, fidelidade, conta, convite PWA, Pix "versão ideal" e a estrutura `DflForm` entregues em 22/12 permanecem; trabalhos certificados posteriores (R15, Bão composto, retentativas) não devem ser refeitos. A lista de pendências da sucessão de 22/12 (OrderCard/Admin, personalização, Bão nativo) deve ser reconferida contra o HEAD antes de agir: parte foi superada por commits posteriores do outro executor.
