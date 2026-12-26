# Governança permanente: hierarquia de autoridade e testes (22/12/2026)

Fonte canônica da regra: `AGENTS.md` (seção "Hierarquia de autoridade e governança de testes"). Este arquivo guarda o índice de autoridade e o registro das justificativas; não repete a regra.

## Índice de autoridade (onde está cada coisa)
- Regras permanentes e proteções: `AGENTS.md` (`CLAUDE.md` só referencia).
- Design DNA absorvido: `docs/DFL-ONE-DESIGN-DNA-ABSORCAO-20261221.md`.
- Convergência com o patrimônio GPT, estado do catálogo/Bão, limites honestos: `docs/DFL-ONE-CONVERGENCIA-SITE-GPT-20261221.md`.
- Homologação: `docs/DFL-HML-SEED-MUSE-20261221.md`.
- Memória persistente do projeto Claude: nota de constituição ONE (feedback), mantida em um único lugar, com adendos datados.
- Continuidade/sucessão: PR #188 (rascunho) na branch `claude/dazzling-brown-nhjuyu`; não abrir branch concorrente; sem merge/publicação/troca da candidata HML sem ordem do dono.

## Reconciliação de instruções antigas
- "Não enfraquecer testes (atualizar os obsoletos)": mantida e esclarecida; atualizar teste obsoleto é obrigação, enfraquecer não é.
- "Preservar o desenho porque o teste fixa": revogada como justificativa.

## Registro de testes atualizados por evolução autorizada
| Teste | Antes fixava | Agora protege |
|---|---|---|
| `test-cx-first-impression` | título "Personalize seu {nome}" | cabeçalho leve (`tone="light"`), nome do item no corpo |
| `test-campaign-banner-reserve` | reserva do aviso sempre ativa | reserva existe e é devolvida se o horário demora |
| `test-customer-experience-browser`, `test-site-r10-assist` | rótulo "DFL Assist" | rótulo "Abrir o Bão" e ausência do nome legado |
| `test-site-catalogo-completude(-browser)` | lote por padronização, medidores antigos | lote só no campo de retiradas, confirmações explícitas, lista plana |
| `test-site-r102-preopening`, `test-site-r236-operational-final` | assinaturas exatas de código | mesmo contrato, assinatura evolutiva |

## Pendências de varredura de testes legados
Testes fora dos fluxos obrigatórios que já falhavam antes (r10 parcial, r28, r32, r55, r77p2) fixam estruturas antigas e não estão registrados em nenhum fluxo; ver se ainda representam proteção real ou devem ser modernizados/aposentados com justificativa.

## Varredura dos dez testes antigos fora do CI (22/12/2026)

Todos já falhavam antes da rodada e foram investigados e modernizados (garantia funcional preservada ou reforçada) e **registrados no CI** (passo "Testes antigos modernizados" em `site-sales-protection.yml`). Novo apoio: `scripts/lib/ts-module-loader.cjs` (carrega módulos TypeScript com o alias `@/`, para testar comportamento em vez de texto).

| Teste | Por que estava obsoleto | O que passou a garantir |
|---|---|---|
| r14 bairro primeiro | Placeholder "Bairro completo" substituído por exemplo com bairros reais | Mesma garantia (um campo de bairro, rua e número) com o texto atual |
| r27 premium | Carregava o motor sem resolver importações; porções agora vêm das unidades declaradas | Executa o motor real; combo do exemplo referencia um lanche real; Bão lê só catálogo confirmado |
| r30 premium | Pins de texto/CSS antigos (trava de rolagem, comentários de seção, mensagens) | Trava de rolagem compartilhada, foco, Escape/Tab, regra de oferta vinculada |
| r34 checkout-care | Telefone de exemplo `99999-9999` é rejeitado de propósito pela regra de telefone | Exemplos com número válido fictício; mesma lógica de prontidão |
| r35 / r36 | Assinatura de `finishOrder` mudou (escolha de avisos); repetição de pedido virou plano verificado por assinatura | Ação "Ir ao campo"; repetir pedido só com cardápio e carrinho idênticos ao da confirmação |
| r37 gate | Dependia do pin de repetição de pedido | Aponta para o plano de repetição que valida os adicionais |
| r235 / r250 | Total por quantidade, validação com repetição de adicional, rótulo de campanha por atributo, Bão em três arquivos | Mesmas garantias nas estruturas atuais |
| v88 r3 | A recuperação consulta a mesma tentativa antes de alegar falha | Mantém incerto só quando a consulta não encontra o pedido; nunca novo POST |

### Inventário honesto da cauda de testes antigos (22/12/2026)

Além dos dez já corrigidos, há **76** arquivos `scripts/test-*` que **não estão em nenhum fluxo do CI** e falham. São, em sua maioria, travas de versões históricas (V33–V90, "release gate", contagem de seções, texto e estrutura de telas já substituídas). Já atualizados nesta rodada (garantia preservada, ainda com mais fixações antigas por remover): `v86-r3-guest-quality` (chave de acompanhamento validada por formato), `v86-r4-addon-contract`, `v86-r5-groups` (servidor revalida grupos de adicionais com repetição) e `v85-r4-cart-review` (assinatura de revisão do carrinho vem da convergência GPT). Tratamento previsto, por prioridade: (1) os que tocam contrato comercial vivo (adicionais, carrinho, pedido, acompanhamento, Bão) são modernizados e registrados no CI; (2) os que só fixam estado histórico de uma versão antiga (gates V85–V90, inventários de release) serão substituídos pelos testes de comportamento vigentes e aposentados com justificativa, nunca em silêncio. Lista atual: `test-admin-v80.cjs`, `test-dfl-msg-m7-site.cjs`, `test-site-msg-m3.cjs`, `test-site-r11-assist.cjs`, `test-site-r12-assist-ui.cjs`, `test-site-r13-assist-conversa.cjs`, `test-site-r251-assist-nudge.cjs`, `test-site-r264-tracking-entry.cjs`, `test-site-r290-premium.cjs`, `test-site-r291-print-station.cjs`, `test-site-r292-admin-premium.cjs`, `test-site-r294-admin-final.cjs`, `test-site-r33-commerce-discovery.cjs`, `test-site-r37-admin-design.cjs`, `test-site-r51-no-token-manual-next-stop.cjs`, `test-site-r62-search-tracking.cjs`, `test-site-r77-video-premium.cjs`, `test-site-v88-r2-draft.cjs`, `test-site-v88-r4-status.cjs`, `test-site-v88-v90-r2-gate.cjs`, `test-site-v88-v90-r3-gate.cjs`, `test-site-v88-v90-r4-gate.cjs`, `test-site-v90-r2-commerce.cjs`, `test-admin-finishing-pass-v33-1.mjs`, `test-admin-history-final-v6.mjs`, `test-admin-history-v10.mjs`, `test-admin-history-v11.mjs`, `test-admin-history-v2.mjs`, `test-admin-history-v7.mjs`, `test-admin-history-v9.mjs`, `test-admin-mobile-feedback-v82-1.mjs`, `test-admin-mobile-history-v3.mjs`, `test-admin-operational-inspector-v34.mjs`, `test-admin-orders-authority-v1.mjs`, `test-admin-orders-merge-v2.mjs`, `test-admin-premium-v1.mjs`, `test-admin-visual-qa-v34-1.mjs`, `test-admin-visual-rebuild-v33.mjs`, `test-admin-visual-v18.mjs`, `test-catalog-v44.mjs`, `test-checkout-success-v16.mjs`, `test-commerce-polish-v54-2.mjs`, `test-commercial-ux-final-v1.mjs`, `test-emergency-orders-v2.mjs`, `test-final-integrity-v53.mjs`, `test-images-commerce-v52.mjs`, `test-messaging-v15-4-completion.mjs`, `test-mobile-commerce-v51.mjs`, `test-rescue-admin-v2.mjs`, `test-site-r59-tracking-card.mjs`, `test-site-r63-cirurgia2.mjs`, `test-site-r64-video-admin.mjs`, `test-site-r65-client-tracking.mjs`, `test-site-v85-1-r1-management-mobile.mjs`, `test-site-v85-1-r10-admin-consolidation.mjs`, `test-site-v85-1-r2-admin-mobile.mjs`, `test-site-v85-1-r3-discovery.mjs`, `test-site-v85-1-r4-thermal.mjs`, `test-site-v85-1-r5-usb-calibration.mjs`, `test-site-v85-1-r6-dual-ticket.mjs`, `test-site-v85-1-r7-operational.mjs`, `test-site-v85-1-r7-release-audit.mjs`, `test-site-v85-1-r9-commerce-performance.mjs`, `test-site-v85-r1-mobile-product.mjs`, `test-site-v85-r2-admin-premium.mjs`, `test-site-v85-r4-cart-review.mjs`, `test-site-v85-r5-release-safe.mjs`, `test-site-v85-release-inventory.mjs`, `test-site-v86-r3-guest-quality.mjs`, `test-site-v86-r4-addon-contract.mjs`, `test-site-v86-r5-groups.mjs`, `test-v55-final-polish.mjs`, `test-v56-3-macro.mjs`, `test-v56-4-cancel-intelligence.mjs`, `test-v56-commerce-admin.mjs`, `test-v56-final.mjs`.

## Testes pulados no GitHub e fora do CI (conferência de 22/12/2026)

**Pulados neste pedido por filtro de branch** (`handler-regression`, `postgres-fence` em `bot-sync-360-lab.yml`): executados no laboratório local, todos passaram — 15 roteiros do bot (inclusive o bilateral com o Entregas no commit fixado `99b2486`), a variante do worker e as duas travas em PostgreSQL 16 descartável. Execução local não substitui o check do GitHub.

**Fora de qualquer fluxo do CI:** 94 roteiros antigos (`test-*` e `check-*`) falham, a maioria travas de versões históricas. Os que falam de segurança, conta ou dinheiro foram conferidos no código:

| Roteiro | O que cobra | Situação real |
|---------|-------------|---------------|
| msg-m3, msg-m4, r26, r29, r32 | Admin conferido no servidor com `isAdminEmail` | Obsoleto: leituras usam `isAdminReader` (dono, ou conta de teste só na homologação); gravações seguem em `isAdminEmail`. |
| v85.1 r9 | Troca de conta limpa o último pedido | Obsoleto: o estado agora é separado por usuário. |
| v88 r2 | Rascunho de visitante apagado ao entrar | Obsoleto: a importação exige autorização e não sobrescreve rascunho existente. |
| v85 r4 | Sacola em revisão bloqueia o checkout | Obsoleto no texto: o botão segue desativado enquanto há revisão. |
| r33 | Valor escrito na frase vence o filtro | Obsoleto na massa de teste (combo com item fora do catálogo não recebe porção inventada). |
| emergency-orders v2 | Fila do Admin se religa sozinha ao voltar à tela | **Diferença real:** hoje há aviso e botão de atualizar; não há religação automática. Melhoria candidata, não iniciada nesta rodada. |

Os demais (estrutura visual antiga, contagem de seções, módulos que o roteiro não carrega) não foram revisados um a um e continuam sem valor de aprovação: **não contam como aprovados**.

## Classificação individual dos 94 testes antigos fora do CI (22/12/2026)

Cada arquivo foi executado e classificado pela primeira condição que falhava. Limite honesto: um teste para na primeira falha, então as verificações seguintes do mesmo arquivo não foram avaliadas, e em "Estrutural obsoleto" a presença da função foi conferida por amostragem, não arquivo a arquivo. "Estrutural obsoleto" e "substituída" não são aprovação da área: a proteção em vigor é a indicada. Nenhum teste foi apagado.

| Classificação | Arquivos |
|---|---|
| Contrato vigente (reativado no CI) | 12 |
| Regressão real (corrigida) | 5 |
| Substituída por proteção superior | 26 |
| Estrutural obsoleto | 50 |
| Ambiental | 1 |

| Arquivo | Classificação | Motivo | Hoje |
|---|---|---|---|
| `check-site-v86-r7-pre-release.mjs` | Ambiental | exige o ponto de partida publicado de uma versão antiga (HEAD fixo) | falha (registrado) |
| `test-site-r11-assist.cjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-r33-commerce-discovery.cjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v88-r2-draft.cjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v88-r4-status.cjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v88-v90-r2-gate.cjs` | Contrato vigente (reativado no CI) | cadeia agregadora volta a passar com os itens reativados | passa |
| `test-site-v88-v90-r3-gate.cjs` | Contrato vigente (reativado no CI) | cadeia agregadora volta a passar com os itens reativados | passa |
| `test-site-v88-v90-r4-gate.cjs` | Contrato vigente (reativado no CI) | cadeia agregadora volta a passar com os itens reativados | passa |
| `test-site-v90-r2-commerce.cjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v85-1-r4-thermal.mjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v85-1-r5-usb-calibration.mjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v85-1-r6-dual-ticket.mjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-site-v85-r3-conversion-resilience.mjs` | Contrato vigente (reativado no CI) | dados fictícios/carregamento modernizados; comportamento passa | passa |
| `test-admin-v80.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r12-assist-ui.cjs` | Estrutural obsoleto | assistente antigo (componentes, filtros e textos substituídos pelo Bão) | falha (registrado) |
| `test-site-r13-assist-conversa.cjs` | Estrutural obsoleto | assistente antigo (componentes, filtros e textos substituídos pelo Bão) | falha (registrado) |
| `test-site-r251-assist-nudge.cjs` | Estrutural obsoleto | assistente antigo (componentes, filtros e textos substituídos pelo Bão) | falha (registrado) |
| `test-site-r264-tracking-entry.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r29-premium.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r290-premium.cjs` | Estrutural obsoleto | assistente antigo (componentes, filtros e textos substituídos pelo Bão) | falha (registrado) |
| `test-site-r291-print-station.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r292-admin-premium.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r294-admin-final.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r37-admin-design.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r40-preopen-release.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r62-search-tracking.cjs` | Estrutural obsoleto | assistente antigo (componentes, filtros e textos substituídos pelo Bão) | falha (registrado) |
| `test-site-r77-video-premium.cjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-accept-card-final.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-final-responsive-v34-3-r1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-finishing-pass-v33-1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-mobile-feedback-v82-1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-mobile-history-final.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-mobile-history-v3.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-mobile-polish-v34-2.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-premium-v1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-reference-refactor.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-visual-qa-v34-1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-visual-rebuild-v33.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-visual-v18.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-checkout-success-v16.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-commerce-polish-v54-2.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-commercial-ux-final-v1.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-final-integrity-v53.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-future-proof-v54.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-rescue-admin-v2.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r59-tracking-card.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r63-cirurgia2.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r64-video-admin.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-r65-client-tracking.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r1-management-mobile.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r10-admin-consolidation.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r2-admin-mobile.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r3-discovery.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r7-operational.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-1-r7-release-audit.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-r1-mobile-product.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v85-r2-admin-premium.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v86-r3-guest-quality.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-site-v86-r5-groups.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-v55-final-polish.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-v55-final.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-v56-commerce-admin.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-v56-final.mjs` | Estrutural obsoleto | fixa nomes de classes, comentários de CSS, textos ou posições de telas já redesenhadas; primeira falha é de apresentação | falha (registrado) |
| `test-admin-history-v10.mjs` | Regressão real (corrigida) | histórico podia deixar de fora os pedidos mais novos acima de 500; corrigido e coberto por test-admin-history-recentes | falha (registrado) |
| `test-admin-history-v11.mjs` | Regressão real (corrigida) | histórico podia deixar de fora os pedidos mais novos acima de 500; corrigido e coberto por test-admin-history-recentes | falha (registrado) |
| `test-admin-history-v7.mjs` | Regressão real (corrigida) | histórico podia deixar de fora os pedidos mais novos acima de 500; corrigido e coberto por test-admin-history-recentes | falha (registrado) |
| `test-admin-operational-inspector-v34.mjs` | Regressão real (corrigida) | status de mensagem aparecia como código interno no cartão do pedido; corrigido. O restante do teste fixa o desenho antigo | falha (registrado) |
| `test-emergency-orders-v2.mjs` | Regressão real (corrigida) | fila não se religava ao voltar à tela ou à internet; corrigido e coberto por test-site-bao-busca-memoria | falha (registrado) |
| `test-dfl-msg-m4-site.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-dfl-msg-m7-site.cjs` | Substituída por proteção superior | política atual de mensagens exige recuperação habilitada e consentimento; continua bloqueando sem envio (coberto pelos testes do bot no CI) | falha (registrado) |
| `test-site-msg-m3.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-site-orders-incident.cjs` | Substituída por proteção superior | funções movidas para biblioteca compartilhada (limpeza de campos vazios do pedido) | falha (registrado) |
| `test-site-r26-operations.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-site-r29-certification.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-site-r32-manual-next-ready.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-site-r42-launch-freeze.cjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-site-r51-no-token-manual-next-stop.cjs` | Substituída por proteção superior | política atual de mensagens exige recuperação habilitada e consentimento; continua bloqueando sem envio (coberto pelos testes do bot no CI) | falha (registrado) |
| `test-admin-history-final-v6.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-admin-history-v12.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-admin-history-v2.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-admin-history-v9.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-admin-orders-authority-v1.mjs` | Substituída por proteção superior | leitura usa isAdminReader (admins permanentes ou conta de teste só na HML) e escrita usa isAdminEmail; revogação segue conferida | falha (registrado) |
| `test-admin-orders-merge-v2.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-catalog-v44.mjs` | Substituída por proteção superior | cardápio agora é um retrato materializado apagado junto com a alteração e relido pelo Admin | falha (registrado) |
| `test-catalog-v46.mjs` | Substituída por proteção superior | cardápio agora é um retrato materializado apagado junto com a alteração e relido pelo Admin | falha (registrado) |
| `test-images-commerce-v52.mjs` | Substituída por proteção superior | bloqueio do carrinho e criação do pedido antes de limpar continuam no código, com expressão ampliada | falha (registrado) |
| `test-messaging-v15-4-completion.mjs` | Substituída por proteção superior | política atual de mensagens exige recuperação habilitada e consentimento; continua bloqueando sem envio (coberto pelos testes do bot no CI) | falha (registrado) |
| `test-mobile-commerce-v51.mjs` | Substituída por proteção superior | bloqueio do carrinho e criação do pedido antes de limpar continuam no código, com expressão ampliada | falha (registrado) |
| `test-site-v85-1-r9-commerce-performance.mjs` | Substituída por proteção superior | rascunho e dados do card são isolados por conta | falha (registrado) |
| `test-site-v85-r4-cart-review.mjs` | Substituída por proteção superior | bloqueio do carrinho e criação do pedido antes de limpar continuam no código, com expressão ampliada | falha (registrado) |
| `test-site-v85-r5-release-safe.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-site-v85-release-inventory.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-site-v86-r4-addon-contract.mjs` | Substituída por proteção superior | consulta do histórico e da fila foi redesenhada (coberta por test-admin-history-recentes e test-guardian-xxxviii-orders) | falha (registrado) |
| `test-v56-3-macro.mjs` | Substituída por proteção superior | política atual de mensagens exige recuperação habilitada e consentimento; continua bloqueando sem envio (coberto pelos testes do bot no CI) | falha (registrado) |

### Segunda passagem: verificações depois da primeira falha (22/12/2026)

Cada arquivo rodou sem parar na primeira falha (cada instrução de topo protegida por try/catch): 204 mensagens de falha, contra uma por arquivo antes. Limites: um arquivo não completa nesse modo (`test-v56-final`), 12 passam hoje e uma falha pode causar outras em cascata.

As verificações que protegem contrato foram conferidas no código atual:

| Garantia | Situação |
|---|---|
| Acesso revogado recusado no Admin | **Lacuna real**: 4 rotas (aceitar, revisar, reenviar e saúde) e o seed HML não conferiam. Corrigido; protegido por `test-admin-acesso-revogado` |
| Só administrador grava; leitura admite conta de teste só na HML | Vigente (`isAdminEmail` / `isAdminReader`, testes HML no CI) |
| Canário de mensagens fecha por padrão | Vigente em `r32ManualNextStopPolicy` |
| Carrinho bloqueado quando precisa de revisão; personalização incompatível recusada | Vigente em `CartModal` |
| Horários só gravam quando alterados; agenda confirma o publicado | Vigente |
| Troca de conta não mostra dados da anterior; visitante oculto para quem está logado | Vigente |
| Ofertas só de categorias visíveis | Vigente |
| Confirmação destrutiva começa no botão seguro; busca do cardápio adiada | Vigente |
| Último pedido por consulta limitada | Vigente (20, para achar o último concluído) |

As demais mensagens dizem respeito a posição, classe, texto ou versão de telas redesenhadas. Essa parte foi lida pela mensagem, não reexecutada uma a uma contra um substituto.

As garantias da tabela passaram a ser conferidas por `scripts/test-site-garantias-historicas.cjs` no CI. É conferência de código, não de comportamento em tela; a leitura das demais mensagens não equivale a certificação.

## 24/12: dois testes fora do CI modernizados
- `test-site-r263-session`: o laboratório passou a oferecer `json()` e a ignorar a anotação de tipo (o produto distingue link vencido de revogado pelo corpo da resposta).
- `test-site-r51-no-token-manual-next-stop`: a política passou a usar guardas negativas (`!==`), mais restritivas; a expectativa acompanha, sem afrouxar.

- 24/12/2026 — test-admin-visual-rebuild-v33 e test-site-pesos-tipograficos passaram a exigir Figtree no lugar de Manrope. Motivo: "Absolute Foundation Evolution Prime" (dono) autorizou trocar a família tipográfica; escolha feita comparando cinco fontes renderizadas. A proteção continua a mesma: uma única fonte carregada, como autoridade, no cliente e no Admin.
- 24/12/2026 — test-site-pc-customization: o fim da página deve ter a mesma cor do rodapé (antes, preto fixo).
- 24/12/2026 — test-site-avisos-pilha: o aviso da vitrine passa a ter o fundo inteiro na cor do tipo (prancha CX48), no lugar do cartão creme com faixa lateral. As cores semânticas e a pilha continuam protegidas.
