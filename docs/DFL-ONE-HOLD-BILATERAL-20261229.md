# Convergência do HOLD bilateral (Site) — 29/12/2026

Mandato colado pelo proprietário: "Terminal Bilateral Convergence", PR #188, sobre a candidata `0bb79e2`.
O parecer do Muse não foi recebido pelo executor do Site: os itens abaixo seguem a lista do mandato.
**Publicado depois na HML do Site (`0769ba27`, conteúdo da `1087791`); ainda não homologado.** Estado vigente: `DFL-ONE-R18-ROTEIRO-BILATERAL-20261229.md`.

| # | Bloqueador | O que mudou | Conferido em | Falta |
|---|---|---|---|---|
| 1 | Recarregar o checkout | Volta à etapa, com momento do Pix e agendamento (antes o agendado podia ir como imediato) | navegador local, 390 px | HML |
| 2 | Totais e cupom | Sacola e Bão usam a mesma conferência do servidor; base parcial é dita; cupom esquecido após o pedido | navegador local | HML |
| 3 | Rótulos | Entrega, retirada e agendado coerentes no checkout e na confirmação | navegador local | HML |
| 4 | Momento do Pix | "Meus pedidos" (conta, aparelho sem conta e vinculados) mostra o momento; registrado nunca é "confirmado" | testes; "Pix na retirada" no navegador | troca pelo Entregas, nas HML |
| 5 | Cache após o painel | Vitrine de cupons relê o cadastro, validade 120 s, painel purga | local: pausado continuava antes de publicar e sumiu depois | purga da borda na HML |
| 6 | Bão | "me conta o que vem…"; horário + entrega na mesma frase; bebida avisada como fora da conta; comparação sem ingredientes cortados | navegador local, 320 e 412 px | casos do parecer do Muse |
| 7 | D01–D05 | Sem mudança de contrato no Site; roteiro em `DFL-HML-MUSE-RETENTATIVAS-20261225.md` | **não executado** | versão final do Entregas e ensaio humano |
| 8 | Pix na HML | Conta de teste confirma Pix e troca o momento só na homologação; aviso ao cliente só do proprietário | testes | HML |

Limites: os pedidos fictícios `HML-10xx` não aceitam confirmação de Pix (só pedidos `site_`): criar um pedido novo.
Pedidos antigos não recebem informação financeira nova. Aceitar e despachar seguem separados: só o Pix antecipado pendente impede a saída.

Testes: todos os passos do fluxo "Site Sales Protection" passaram localmente, com `scripts/test-site-hold-bilateral.cjs` novo.
Na pasta `scripts/` há outros testes fora do fluxo (vários de navegador) que já falhavam na versão anterior a esta.
