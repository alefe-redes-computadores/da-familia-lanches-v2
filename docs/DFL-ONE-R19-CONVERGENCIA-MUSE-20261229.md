# Convergência direcionada — parecer Muse no par Site 4db01e4 × Entregas 722a457 (29/12/2026)

Mandato do dono "Targeted Final Convergence" (PR #188). Sem merge, produção ou mensagens reais; nenhuma regra de negócio alterada.
O texto integral do parecer não foi recebido pelo executor: os diagnósticos abaixo partem do resumo colado pelo dono.

| Item | Diagnóstico | Correção | Evidência | Situação |
|---|---|---|---|---|
| 1. Linha do tempo do cliente | Quem compra sem conta só tinha o andamento consultado com "Meus pedidos" aberto; o aviso da página inicial ficava parado. Cliente logado usa escuta ao vivo do mesmo pedido. | `lib/guestOrderRefresh.ts` (uma leitura), usada pela página inicial (abrir, voltar, 90 s) e pela janela | jornada "convidado…", defeito plantado | Laboratório. Causa no cenário exato do Muse não confirmada (não se sabe se era convidado) |
| 2. Agendado 1006 atrasado / horário vencido no checkout | Cliente via "Pedido agendado" para sempre; rascunho trazia horário passado | "Agendamento atrasado" (janela, banner, início, convidado, link público); rascunho descarta horário passado | teste, jornada, defeito plantado | Laboratório |
| 3. Troco calculado | Só a confirmação calculava | `changeLine` no checkout, confirmação, "Meus pedidos" e cartão do Admin | teste | Laboratório |
| 4. Bão / "teto removível" | Interpretado como: limite e "só combos" precisam poder ser tirados na barra "Sua compra" | "Tirar o limite" e "Ver lanches também" | teste | Interpretação do executor: confirmar com o parecer |
| 5. Versão | Selo com 7 caracteres, `/api/health` com 12; commit de publicação vazio dava SHA diferente do aplicativo | 12 caracteres em tudo; publicar o próprio commit do aplicativo com `[hml]` | conferir `/api/health` após publicar | Resolvido na publicação |
| 6. Reenvio de aviso com falha | Sem agendador na HML, o pendente só saía por atividade; não havia ação no Admin | Admin > saúde da operação: "Reenviar avisos pendentes ao Entregas" (`/api/admin/orders/relay-pending`), mesmo envio, respeita espera e limite, não reativa falhas definitivas | teste, contrato de rota | Envio real na HML não exercitado. Agendador: só produção (VPS, 15 min) |
| 7. Pix bilateral e D01–D05 hospedados | Ausência de exercício, não falha demonstrada | — | — | Não certificado; pedido ao executor do Entregas |

Próximos passos: publicar a candidata só na HML, pedir ao Entregas a conferência do par e ao Muse o reteste dos itens 1 a 6.

## Rodada causal (30/12/2026) — parecer HOLD da 4f6d169c05f0

Recebido só o resumo colado pelo dono (S01–S07). Ramo `claude/lucid-bell-5r2q6o` = `claude/dazzling-brown-nhjuyu`, PR #188. HML continua na 4f6d169c05f0 até nova autorização. Sem merge, produção ou mensagens reais.

| Item | Causa confirmada | Correção | Prova | Situação |
|---|---|---|---|---|
| Bão | Palavra desconhecida virava filtro de ingrediente em frase sem outro critério ("dele", "remover", "mostra"); "remover o teto" não era lido como retirada e abria assunto novo, apagando combo e retiradas | O cardápio decide o que vira filtro (ou pedido explícito "com/tem X"); referências e verbos de conversa nunca são gosto; um só conjunto de verbos de retirada; retirada uma a uma em "Sua compra"; contexto antigo se limpa na fala seguinte | `test-site-bao-preferencia-autentica.cjs` | Corrigido, falta homologar |
| Reenvio | A HML não tem `DFL_BOT_RECOVERY_ENABLED`, `DFL_MESSAGING_MANUAL_RETRY_ENABLED`, dono do reenvio nem serviço de mensagens; "Conferir avisos" respondia OFF e a tela dizia "não foi possível conferir" | A tela diz que o reenvio está desligado no ambiente. Variáveis não foram ligadas (`DFL_BOT_*` bloqueia a carga do `/hml`) | `test-site-r19-convergencia-muse.cjs`; duplicidade em `test-site-bot-recovery.cjs` (duas autorizações simultâneas, um aviso) | Envio real na HML impossível por isolamento; só laboratório |
| Link privado | A emissão não fica no Site: é no Entregas, Mais › Acompanhamento › "Emitir link privado". O Site abre o link e permite colar em "Meus pedidos" | Nenhuma no Site | Código das duas pontas | Falta exercitar no par |
| Atualização sem navegar | Link: 30 s; visitante na página inicial: 90 s e ao voltar à aba; cliente com conta: ao vivo | — | Jornada do visitante; código | Falta homologar |
| Preparo antecipado | Regra aprovada registrada: atrasado após o horário e preparo barrado no fim do expediente. Não há regra aprovada que impeça começar ANTES do horário | Nenhuma (não se inventa regra) | `src/lib/preparationGaps.ts` | Decisão do dono |
| Registros não fictícios | O painel conta todo documento sem marca sintética; compra feita pelo fluxo normal não recebe a marca. Origem dos 2 registros NÃO confirmada (sem acesso ao banco daqui). Comunicação real: a HML não tem endereço nem chave de envio | `/hml` › Detalhes técnicos passa a listar origem, data e consentimento de cada um, sem dado pessoal e sem escrita | `test-site-hml-origem-sem-marca.cjs` | Ver após publicar |

Gates locais: regressão 155/155, proteções sem falha, 18/18 defeitos plantados detectados, 20/20 jornadas, tipos e build.

Próximos passos: CI na PR 188 → autorização para publicar na HML → ler a origem dos registros no `/hml` → reteste com o Entregas (link privado e Pix) depois da correção de rotas dele.

Achado do laboratório do par (Entregas, 30/12): com o link aberto, depois de "Encerrar sem entregar", "Aceitar a taxa" respondia com erro genérico. Agora a oferta sai e a tela diz que a loja encerrou a tentativa (`RedeliveryBox`). O mesmo laboratório informou como aprovados, contra a 4f6d169: retentativa sem e com taxa, recusa do aceite antigo, Pix nos dois sentidos e o reenvio após queda do Entregas (1 enviado, sem duplicar). A causa de "A rota foi atualizada" é do Entregas e foi corrigida lá.

## Publicação da rodada causal (30/12/2026)

- Publicada na HML do Site: `62140699d82c` (dpl_F7me171N1KHDtPExZGAtRWrS5hpP; `/api/health` conferido). Retorno: dpl_DcJzBaHNxZUuWsyzW47NYpxgHSCX (4f6d169c05f0). Entregas HML: `810295f88207`.
- Autorização do dono: publicações seguintes só na HML, na PR 188, após gates e isolamento, sem pedir de novo dentro do mandato "Controlled HML Release & Terminal Certification". Sem merge, produção ou mensagens reais.
- Decisão do dono: a loja pode iniciar o preparo antes do horário agendado; nenhum bloqueio novo. Encerra a pendência acima. Coberto em `test-site-r19-convergencia-muse.cjs`.
- Isolamento conferido nas variáveis do projeto HML (só nomes e valores de chaves liga/desliga): nenhum endereço ou chave de serviço de mensagens; `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED`, `DFL_BOT_PIX_SYNC_ENABLED` e `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` desligadas.
- Mensageria: serviço indisponível na HML. Reenvio e agendador produtivo de 15 min ficam para o Caderno Vivo.

### Roteiro para o Muse (par `62140699d82c` × `810295f88207`, nada certificado ainda no hospedado)

1. Bão: montar uma compra, dizer "o dele sem queijo", "remover o teto"; as opções voltam, o combo continua e "Sua compra" deixa tirar cada preferência.
2. Link privado: no Entregas, Mais › Acompanhamento › "Emitir link privado"; abrir como visitante e como cliente com conta; mudar a etapa e esperar sem navegar (link 30 s, página inicial 90 s).
3. Nova tentativa sem taxa e com taxa.
4. Encerrar a tentativa no Entregas com o link aberto e tocar "Aceitar a taxa": a oferta sai e aparece "A loja encerrou essa tentativa".
5. Pix nos dois sentidos; D01–D05; conferir que nada duplica.
6. Agendado: iniciar preparo antes do horário deve funcionar; vencido continua travado.
7. `/hml` › Detalhes técnicos: anotar origem, data e consentimento dos registros "Sem marca". Não excluir.
8. Admin › pedido › "Conferir avisos": deve dizer que o reenvio está desligado neste ambiente.

Achado do Entregas no par `62140699d82c` × `810295f88207` (laboratório, só a tentativa sem taxa; link do visitante atualizou sozinho): em "Meus pedidos", com a tentativa confirmada e ainda sem nova saída, o aviso seguia mandando "Peça uma nova tentativa". Corrigido em `deliveryTracking.ts` (todos os estados depois do pedido) e, em "Meus pedidos", só a caixa da tentativa conta o andamento. O APK 771 fala com produção: o par na HML se certifica pela web do Entregas, que o dono congelou em `810295f88207`.

## R19 Final (30/12/2026): candidata para o Muse

**Site HML:** `de119625f47b` (`dpl_7My68SGdNpC8e8Ry3xCkndWMhGTS`, `/api/health` conferido). Difere de `8b5067e` só na cor do aviso de preparo antecipado. **Entregas HML:** `cae8f49eff80`, informado e conferido pelo executor dele.

**Antes de testar:** em `/hml` do Entregas tocar "Preparar / restaurar cenários" (sem isso o link privado não inclui pedido do Site).

Repetir só o que reprovou:
1. Pedido feito na HML leva a marca de teste nos dois lados.
2. Entrega que voltou: "Finalizado" no Admin exige confirmar a entrega em nova tentativa; o Entregas conclui sem marcar pago.
3. "Saiu para Entrega" pela loja: o cliente lê que a loja registrou a saída, sem posição inventada.
4. Cartão do Admin diz quando o Entregas não aplicou, recusou ou não recebeu.
5. Link privado do pedido do Site, como visitante, sem login.
6. Agendado: aviso discreto antes da hora, sem bloquear; vencido diz o que fazer.
7. Teto de adicionais explicado; aviso de envio termina em 20 s sem confirmação.
8. `/pedir`, `/insta`, `/whats`, `/ifood` (na HML os canais reais ficam desligados).

**Conferido em laboratório:** 155 testes de regressão, proteções, 20 jornadas e checks do GitHub em `8b5067e`; par com o Entregas, segundo o executor dele; cartão do Admin agendado em largura de celular.
**Não conferido:** par hospedado; telas do cliente dos itens 6 e 7 por captura; aparelho físico.
**Limite conhecido:** depois de um retorno, com o Entregas fora do ar, o Site não tem ação de "nova saída"; só permite finalizar confirmando a nova tentativa.

**BOT:** `worker` v98 e `ingest` v79 publicados com retentativa desligada. Certificação real só depois da ativação, que espera a produção de Site e Entregas.
**Links em produção:** respondem 404 hoje; passam a funcionar quando esta versão for publicada em produção.

## R23 (30/12/2026): última homologação conjunta em HML

**Site HML:** `52d957d4` (PR 188). **Entregas HML:** `9e82f7a8`, informado pelo executor dele (conferir `/api/system/release`). Substitui o roteiro R19 acima.

**Defeitos corrigidos (implementados, conferidos em laboratório, não certificados na HML)**
- Saída marcada pelo Site: passa a operar no Entregas (lado do Entregas).
- Etapa sem resposta: o Admin repete uma vez e confere o registro antes de afirmar qualquer coisa.
- Sessão encerrada: a tela diz o motivo. A causa da queda do Muse não foi comprovada; na HML o cliente e o Admin dividem o mesmo endereço e a mesma sessão.
- Relatórios: o aviso culpava o Entregas pelo resumo do próprio Site. "Montar o resumo" percorre todos os pedidos (só o dono; a conta de teste lê).
- "Tudo": histórico inteiro em vendas e acertos; sem recorte apresentado como total.
- Acertos do Entregas no Admin do Site; valor desconhecido aparece como "não informado".
- Contraste de `/ir/[canal]` e selo do topo do Admin.

**Roteiro:** pedido novo, saída pelo Site, alocar e concluir no Entregas; aceitar e avançar etapas no Admin; baixa na primeira tentativa; Relatórios em "Hoje" e "Tudo" (comparar acertos com o Entregas); `/ir/whats`; selo do topo; repetir só o que reprovou antes.

**Limitação da HML:** canais reais desligados; reenvio automático de fila só por evento ou acesso.
**Não certificado:** par hospedado; aparelho; link privado sem login; BOT com retentativa ligada (segue desligada e não foi reconferido nesta rodada); queda de sessão.
**Dependência de produção:** publicar Site e Entregas compatíveis; regras do banco; ativação do BOT; destinos reais dos links.

## R22 (30/12/2026): convergência para produção (sobre o parecer R21 HOLD)

| Item | Situação |
| --- | --- |
| S01 Pix sem confirmação | Site: baixa pelo Admin passa a confirmar o Pix na entrega e avisa o Entregas. Baixa pelo Entregas depende de ele enviar `delivery.payment_confirmed` (o Site aceita; lido no código). Implementado, sem laboratório bilateral |
| S02 "Confirmando na nuvem" presa | Causa: o desfecho não usava a chave do aviso de progresso, que ficava na tela. Corrigido; conferência no servidor ganhou prazo. Tempos por etapa não medidos na HML |
| S03 combos HML-1008/1004 | Dados fictícios antigos sem composição; aviso correto, nada alterado |
| S04 4 registros não fictícios | Aguardando coleções e identificadores do Entregas. P0 aberto |
| S05 relatórios | Sem mudança; acertos não certificados no par |
| S06 link de visitante | Envio automático não registrou execução na HML (nenhum log `tracking/fastlane`); indício de chave desligada, não comprovado |
| S07 BOT | Sem mudança; item desistido não reenviado |

**Produção: não elegível** (S01 sem laboratório bilateral, S04 aberto). Rollback HML: deployment de `52d957d4`.

### R22: conferência do Pix entre os dois códigos (30/12/2026)
Código real do Site (`af27038`) e do Entregas (`c7347a19`, leitura) executado um contra o outro, com banco simulado: baixa no Entregas aplicada no Site e baixa no Site aplicada no Entregas, repetição sem duplicar nos dois sentidos. Não cobre publicação, fila real, credenciais nem reenvio após queda.

Produção hoje: `43cc8ff80ca8`, `/api/health` com integração configurada e relay ligado (também é o ponto de rollback).

### R22: Pix sem robô e troca segura das regras (30/12/2026)
- Recepção, confirmação manual e baixa registram o pagamento com qualquer chave `DFL_BOT_*`; só o aviso ao cliente continua travado. Pedido já pago recebe o aviso do Entregas como processado.
- **Publicar, nesta ordem:** 1) Site (o Admin novo funciona com as regras atuais); 2) conferir `/api/health`; 3) fechar e reabrir o Admin em todos os aparelhos; 4) publicar `firestore.rules` do HEAD.
- Admin antigo ainda aberto depois das regras: a mudança de etapa é recusada pelo banco, nada é gravado; reabrir resolve. Cliente não é afetado (grava só pelo servidor).
- **Voltar atrás, nesta ordem:** 1) regras anteriores (`git show 9bea23c55b14:firestore.rules`); 2) Site `43cc8ff80ca8`.
- Service worker do Admin busca a rede primeiro; o cache só vale sem conexão.

### R22: os quatro "não fictícios" (verificação do dono, 30/12, 11h19)
- Finais 21B42F, A9DA76, EBDD9F e 1351D8, coleção Pedidos, "conta de teste registrada", base `dfl-finance` no servidor e no navegador.
- Causa provável (datas dos quatro ainda não vistas): a marca passou a ser gravada na publicação `8b5067e` (30/12, 11h22 UTC); antes disso toda compra de teste saía sem ela. A compra pela única rota de criação já grava a marca.
- O painel agora mostra a data e separa "anterior à marca". Nada é apagado nem remarcado; pedido de teste sem marca criado depois continua como alerta.

## R22 terminal (30/12/2026) — continuidade

**Código:** `cd8e2d95` (PR #188; `claude/lucid-bell-5r2q6o` = `claude/dazzling-brown-nhjuyu`), 11 verificações do GitHub verdes; local 155/155 e proteções sem falha. Este parágrafo entra em commit só de documento. HML segue `52d957d4`; produção `43cc8ff80ca8`. Entregas conferido: `b694420d`.

| Item | Feito | Prova | Falta |
|---|---|---|---|
| S01 Pix | Sem dependência do BOT; pedido pago reconhece o aviso | Código das duas pontas em banco simulado (ida, volta, repetição, simultâneo, BOT desligado) | Par publicado |
| S02 Nuvem | Prazo em acesso, leitura prévia, fidelidade, gravação direta e conferência; acesso preso não envia; tempos no console | `test-site-r22-bloqueadores.cjs` | Medir na HML. Sessão: o Admin divide o login do navegador com o Site; entrar com outra conta em outra aba a encerra (a tela já explica) |
| S03 Sem marca | Painel separa "anterior à marca" (antes de 30/12 11h22 UTC) e mostra data | teste R22 | Datas dos quatro no `/hml` publicado; procedência não comprovada até lá |
| S04 Combo | Jornada real confere componentes e bebida do combo comprado | `test-site-jornadas-emulador.cjs`, `test-site-composicao-contratada.cjs` | HML-1004/1008 seguem históricos; conferir no Entregas publicado |
| S05 Relatórios | Sem mudança | testes de relatórios na suíte | Acertos conferidos no par publicado |
| S06 Link | Sem defeito no código do Site identificado. Envio automático exige `..._AUTO_ACCEPT/ISSUE/PROVIDER_CERTIFIED` e provedor, que a HML não tem (isolamento). Link manual: Entregas › Mais › Acompanhamento | leitura de `automaticInitialHandoff.ts`, `r27ProviderPolicy.ts` e variáveis da HML | Exercitar D01–D05 no par; conferir as variáveis AUTO na produção |
| S07 BOT | Sem mudança; item desistido não reenviado | — | Decidir no ambiente com mensageria |
| S08 Regras | Ordem de publicação e volta (seção acima) | leitura das regras e do service worker | Executar na janela produtiva |

**Residual aberto:** par publicado (Pix, D01–D05, acertos), datas dos quatro, variáveis de acompanhamento da produção, BOT, pendências GOLD de campanhas/canais/Equipe não reexaminadas nesta rodada, e no Entregas: contadores da Home e busca do Ligeiro (informado pelo executor dele). **Produção: não elegível.**

**Publicação (30/12/2026):** o dono autorizou publicar a candidata `83d9182a` só na HML ("Terminal HML Delivery"). A marca `[hml]` é exigida pelo projeto; este commit muda só este documento, o código é o de `83d9182a`. Sem merge, produção, regras produtivas ou envios reais.

## R25 — Convergência bilateral (30/12/2026)

**Base:** Site `b8718349` (PR #188) × Entregas `8b067e14` (PR #33). Sem merge, produção, regras produtivas ou mensagens reais.

### Auditoria causal e correções reais no Site
- **`src/lib/integration/server/messagingProjection.ts`:** `change_for` enviava `order.trocoPara` cru mesmo em eventos `order.payment_confirmed`, `order.pix_copied` ou pedidos `pix`, permitindo vazamento de troco residual após conversão dinheiro→Pix. Corrigido para `null` nos eventos/pedidos Pix; dinheiro preservado. Regressão dedicada: `scripts/test-site-r25-pix-no-change.cjs`.
- **`src/components/admin/EntregasSettlement.tsx`:** chave React `key={driver.name}` podia colidir quando dois motoboys compartilham o mesmo nome de exibição; ajustado para ``key={`${driver.name}-${index}`}``.
- **`scripts/test-fin01-bilateral.cjs`:** harness bilateral desatualizado frente ao Entregas atual (`@/lib/integration/server/siteFetch` e `isSitePixSignal` em `sitePixCopy`). Atualizado para carregar o `siteFetch.ts` real do Entregas e validar `isSitePixSignal`; executado contra o par real `8b067e14` × Site HEAD (**PASS**: HMAC real, HTTP handlers dos dois repos, flag OFF, ACK falso, event ID incorreto, recibos atômicos, conversão dinheiro→Pix e replay).

### Confronto dos demais achados R18/R19/R22/R23 no código atual
- **Pix sem momento (`orders/route.ts`):** padrão `"entrega"` quando omitido; valor inválido recusado com `PAYMENT_PIX_MOMENT_REQUIRED`.
- **Confirmação Pix desvinculada do BOT (`confirm-pix/route.ts`, `pixConfirmation.ts`):** registro financeiro sempre válido com qualquer chave `DFL_BOT_*`; notificação ao cliente restrita a administrador permanente + flag.
- **Reenvio manual (`relay-pending/route.ts`, `OperationHealthAdmin.tsx`):** restrito a `isAdminEmail`; informa claramente quando desligado no ambiente.
- **Relatórios integrados (`reports/entregas/route.ts`, `entregasSummary.ts`):** round-trip em memória com `buildSiteSummary` do Entregas **PASS** (completo, parcial/`null` preservado como `"não informado"`, sem PII, `all: true` sem recorte de 92 dias).
- **Bão, preferências, busca, combo, fila e bloqueadores R22:** suítes `test-site-bao-preferencia-autentica`, `test-site-bao-correcoes-sucessivas`, `test-site-bao-momentos`, `test-site-bao-fundacao`, `test-site-fila-recuperacao`, `test-site-hold-bilateral`, `test-site-composicao-contratada` e `test-site-busca-inteligente` **PASS**.

### Pendências que permanecem com impedimento real (sem falso verde)
- **Certificação hospedada (Muse autenticado):** par HML Site × Entregas (Pix bilateral, D01–D05, link privado visitante com autoupdate e revogação, comparação visual GOLD, confirmação de `/api/health` e `/api/system/release` — ambos protegidos por Vercel Authentication / HTTP 302).
- **Dependências externas / produção:** evento histórico desistido do BOT (não localizado nos repos); agendador VPS de 15 min e envio real (desligados na HML por isolamento); ordem produtiva de publicação e `firestore.rules`.

## R26 — Intervenção Direcionada Final (30/12/2026, cota crítica)

**Baseline:** Site `e16e0e3a` (PR #188) × Entregas `59749ad3` (PR #33). **Muse:** HOLD.

### 1. Atenção `14 × lista 11 × saúde 12` — **CORRIGIDO no Site (unificado)**
- **Arquivos:** `src/app/admin/page.tsx` linhas 550 (`attentionOnly`), 579 (`priorityOrder`), 1026 (`BaoGestorCard`), 1028 (`OperationHealthAdmin`) e `src/components/admin/OperationHealthAdmin.tsx`.
- **Causa:** `counts.attention` (linha 520) usava `attentionOrderIds(operationalPedidos, now)`, que **inclui pedidos `Agendado` atrasados**. O filtro `attentionOnly` e `priorityOrder` descartavam `"Agendado"` (corrigido em `fa2976e3`). Em seguida, `OperationHealthAdmin` (e `BaoGestorCard`) ainda recebiam `pedidos` bruto em vez de `operationalPedidos`, e `OperationHealthAdmin` calculava `Date.now()` próprio no render.
- **Correção:** `page.tsx:1026,1028` passa `operationalPedidos` e o relógio compartilhado `now={now}` para `OperationHealthAdmin`; o componente memoiza `active`, `attentionIds` e `attention` sobre a mesma população e `effectiveNow = sharedNow ?? clockMs`, preservando isolamento e filtros legítimos.

### 2. Divergência `#05C2AF9E` (Site `Pronto` × Entregas `Aceito`) — **OUTBOX CONFIRMADO ENTREGUE (`HTTP 201`) / NÃO ALTERADO ÀS CEGAS**
- **Evidência real dos logs de runtime do Vercel (`dfl-site-tracking-hml`, 30/12/2026):** os 4 eventos de `site_81fc98ec1d7fcaa4206328f786d2cefd05c2af9e` saíram da outbox do Site e receberam **HTTP `201` (`alreadyAcknowledged: false`)** do Entregas:
  1. `19:32:42.314Z` `POST /api/orders` → `evt-v1__order.created__site_81fc98ec1d7fcaa4206328f786d2cefd05c2af9e__created` (`201`, `originalEventAt: 19:32:39.244Z`).
  2. `19:33:17.717Z` `POST /api/admin/orders/accept` → `...__commercial-acceptance-v1` (`201`, `originalEventAt: 19:33:15.998Z`).
  3. `19:33:29.249Z` `POST /api/admin/orders/stage` → `...__status-1798659207970` (`201`, `originalEventAt: 19:33:27.970Z`).
  4. `19:33:44.827Z` `POST /api/admin/orders/stage` → `...__status-1798659223652` (`201`, `originalEventAt: 19:33:43.652Z`).
- **Diagnóstico:** **não** é evento não entregue nem recusado com 4xx/5xx. Como `dfl-entregas/lib/integration/server/siteOrderPersistence.ts:958` retorna HTTP `201` mesmo quando `applyIncoming === false` (`outcome: 'refused', outcome_reason: 'stale_revision'`), e este ambiente não possui credencial Firestore Admin (`FIREBASE_TOKEN`, `GOOGLE_APPLICATION_CREDENTIALS` e `FIREBASE_SERVICE_ACCOUNT_KEY` ausentes), a leitura direta do recibo `integration_inbox/evt-v1__order.updated__site_81fc98ec1d7fcaa4206328f786d2cefd05c2af9e__status-1798659223652` fica como **DEPENDÊNCIA EXTERNA** antes de alterar ordenação/autoridade bilateral.
- **Distinção explícita no relay (`src/lib/integration/server/relay.ts`):** `processClaimed` agora preserva `{ status, outcome, reason }` no resultado (`RelayDrainResult.results`) e nos logs, classificando `applied`, `already_applied`, `legitimate_discard` (`refused`), `pending_application` (`pending`) e `http_only_unverified` (`received`), emitindo `console.warn` quando HTTP 2xx não comprova aplicação efetiva.

### 3. Bloqueio de saída de rota no Entregas (checklist 4/4 → conflito de versão → reload 0/4 `Montando`) — **CORRIGIDO no Entregas**
- **Causas encontradas e fechadas no Entregas:**
  1. `lib/operation/remoteOperationGuards.ts` (`isRevisionOnlyAdvance`): `Object.keys(v)` incluía chaves próprias com valor `undefined` (que `sanitizeForFirebase` omite no Firestore), gerando falso `RouteDepartureConflict` em `setRouteDepartureReady`/`startRoute`/`observedWithSiteNotices`. Corrigido ignorando apenas `undefined` (`null`, `false`, `0`, mudanças materiais e relógio antigo seguem recusados).
  2. `components/routes/RouteDepartureChecklist.tsx`: o rascunho de checkboxes ficava apenas em `useState`, perdendo `4/4` após conflito/reload. Agora persiste apenas os fingerprints das tarefas não contextuais em `sessionStorage` (`dfl-departure-draft-v1:<routeId>`), revalidados integralmente por `matchingDepartureTasks` contra os fatos vivos e limpos ao confirmar/preparar/iniciar.

### 4. Bão aberto / exclusão / composição estruturada
- `EXCLUSION_FAMILIES` (`src/lib/dflAssistRecommendations.ts`) permanece preservado (`test-site-r26-bao-exclusions.cjs`).
- **Pendente:** reproduzir e capturar a frase exata do Muse onde o Bão aberto roteou solicitação operacional como consulta à sacola (`baoService.ts`/`baoFollowUp.ts`) e conferir o payload de composição estruturada de `#05C2AF9E`.

### Preservação
- Pix, `change_for` nulo em Pix, identidade, isolamento, `DDABFC5C` (R$ 20,99 concluído bilateral sem crash), `site-summary` e idempotência preservados integralmente. Sem merge, sem produção, sem APK novo.

### R27 — continuidade bilateral diferencial
- Entregas preservado: `5dc9daa96045a03631663d55b8bab41a9cf61582`; laboratório terminal real de saída/CAS, checklist, retorno/reinserção/segunda saída e ACK concorrente aprovado com banco simulado.
- Site: o relay perdia o resultado operacional do ACK ao retentar a projeção e podia registrar `not_sent` depois do 2xx confirmado. Resultado e motivo passam a integrar a mesma transação de ACK da outbox; a projeção local é recuperável sem repetir transporte, com lease preservado. ACK histórico sem resultado permanece recebido sem aplicação comprovada. Asserção textual R228 obsoleta reconciliada com o contrato e teste comportamental.
- Evidência local: cinco classificações com falha de mensageria e retry, falha da projeção de sync e recuperação sem POST duplicado; FIN01 bilateral (HMAC/handlers reais, bancos simulados), convergência bilateral, fila, 155/155 suíte reconciliada e TypeScript. Não equivale a homologação autenticada.
- Muse: verificar #05C2AF9E sem editar histórico; segunda saída histórica e nova, contador Atenção/Operação, aplicação e retentativa dos recibos, visita/autoupdate, BOT, D/E e residuais cumulativos. Sem merge, produção ou APK.

### R28 — residual bilateral (base 13b08a9f)
- G01: exclusões encadeadas e por continuidade no plano, resolução por família de ingrediente e retirada autorizada do catálogo, chaves por unidade do combo até modal de confirmação explícita; composição contratada mantém a autoridade da API. Sem autorização de retirada, não prometer exclusão. Teste comportamental sintético de plano, recomendação, unidades, normalização e composição; Muse deve executar checkout/cozinha para os dois tipos de frase e turnos sucessivos.
- G03: consumir explicitamente campos opcionais da remuneração variável, adições e acerto líquido; distinguir desconhecido de zero e evitar recontagem da diária. Parear com a revisão R28 da PR #33.
- Preservado o PASS R27 de jornada bilateral, Pix e ACK. Recibos históricos reais, visitante/BOT/D-E, campanhas, permissões hospedadas e Android físico continuam sem nova aferição; não há autorização de promoção produtiva.
- Gate Chromium R28 52954451501: teste anterior aguardava adicionar tudo com retirada não confirmada. R28 exige escolha individual; contrato visual do grupo agora diferencia itens prontos dos itens a revisar. Teste Chromium exige a ação de escolha e ausência de adição em lote neste caso. Nova execução necessária.

### R29 — Sucessão emergencial Gemini (base R28 `46364a8e`, sem checkpoint zip anexado)
- **Transporte:** GitHub HTTPS/GH_TOKEN operacional. `ONE-DFL-R29-CHECKPOINT.zip` (commits locais `e8412d7f`/`255e4f89`) não estava presente neste ambiente; correções aplicadas diretamente sobre a baseline R28 verificada (`46364a8e`).
- **R29-B01 (`src/lib/baoPlan.ts`):** `BaoPlanLine` aceita `unitKeys?: string[]` explícito; exclusão ambígua que casa múltiplos lanches do combo não é mais aplicada automaticamente a todas as unidades (marca `unconfirmed` e `needsChoice: true`).
- **R29-B02 (`src/components/layout/bao-chat/useBaoAsk.ts`, `src/lib/baoSuggestions.ts`):** ajustes individuais preservam bebidas e demais linhas do plano (`lines.map` em vez de substituir por linha única).
- **R29-B03 (`src/lib/baoFollowUp.ts`):** `parseBaoFollowUp` extrai exclusões compostas (`"sem presunto e queijo nele"`, `"tira a cebola e o tomate dele"`), consumidas integralmente por `useBaoAsk.ts`.
- **R29-B04 (`src/lib/baoConversation.ts`):** qualificadores de bebida (`zero`, `diet`, `light`, `lata`, `garrafa`, `pet`, etc.) adjacentes a marca/bebida não contaminam `terms` dos lanches.
- **R29-C02 (`src/components/layout/AdminOrderRevision.tsx`):** editor reutiliza `contentsLine` e `kitchenLines` de `src/lib/orderComposition.ts` para exibir componentes internos e personalizações sem transformá-los em linhas cobradas separadamente.
- **Campanha 31/12:** rotas existentes `/p/[code]`, `/ir/[canal]` e `/pedir` preservadas (sem reconstrução da Central de Campanhas).
- **Verificação:** `test-site-r29-terminal.cjs` (registrado em `site-sales-protection.yml`), `test-site-bao-preferencia-autentica`, `test-site-bao-correcoes-sucessivas`, `test-site-r26-bao-exclusions`, `test-site-composicao-contratada`, `test-site-governanca-qualidade` (`590` testes), `tsc --noEmit` e `git diff --check` **PASS**.
