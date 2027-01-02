# D05 — link reutilizável: ativação controlada só na HML (autorizada, ainda NÃO executada)

Autorizada pelo proprietário em 28/12/2026 (UTC), no chat do Site: "Autorizada a ativação do link reutilizável exclusivamente em HML para certificação D05, com dados sintéticos, validade, isolamento e proteção contra acesso indevido." Produção, BOT e mensagens reais seguem desativados.

Atualização do lado Entregas (informada pelo executor, ainda por conferir no código publicado): a rota `internal/hml-tracking` ganha `d05_on`/`d05_off`, e `d05_off` revoga todos os links reutilizáveis ativos do tenant HML.

## O que liga
No Firestore **de homologação**, no documento `tracking_capabilities_v1/<tenant HML>`, o campo `link_policy: "reusable_v1"` (junção, sem mexer nos demais).
Não é variável de ambiente nem publicação. Na HML do Entregas `9aa9b09d` (`dpl_2JoXsYFrfTpQWrkJ9oXZyfrqw19e`), informado pelo executor do Entregas, há o botão em `/hml`, cartão "Link que abre mais de uma vez": "Ligar ensaio" (`d05_on`, já inclui `dfl_site`) e "Desligar ensaio" (`d05_off`, restaura e revoga os links reutilizáveis ativos). Exige a sessão do proprietário ou testador. Site HML: `2f0f275` (`dpl_G9uN5pWWMBnVrxDCi1KAyyhyGwEA`). Passo a passo: `docs/DFL-HML-ROTEIRO-ENTREGAS-20261228.md` (branch `claude/epic-fermat-is4y8s` do Entregas).

## Demonstrações feitas em laboratório (28/12, código publicado do Entregas cc5e2fe; sem rede, sem Firestore real)
| Exigência | Evidência | Limite |
|---|---|---|
| Outra loja/pedido não abre, não consulta, não revoga | `scripts/lab-site-link-isolation.cjs` | em memória |
| Prazo ≤ 30 dias, 48 h só consulta após encerrar, reabre, reenvio não invalida | `scripts/test-d05-reusable-link.cjs` (Entregas) | em memória |
| Site aceita 30 dias e recusa 31 | `scripts/test-site-r25-p9-handoff.cjs` | contrato |
| Entrega do link sem mensagem real | `test-r265-link-handoff.cjs` (Entregas) | local |
| Sem aviso automático | capacidades HML: `mode: MANUAL`, `event_modes: {}` | conferido no código, não no banco |

## Ainda não demonstrado (conferir antes e durante a ativação)
- Que o tenant e o banco da HML são os de homologação no momento da gravação (`action: status` da rota HML: `adminProject`, `clientProject`).
- Valores de `DFL_SITE_TRACKING_ENABLED` (Site HML) e `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED` (Entregas HML): as variáveis do Site existem, o valor não foi lido.
- Pedido vindo do Site: as capacidades HML trazem `eligible_origins: ["manual"]`. Para o ensaio com pedido do Site é preciso incluir `dfl_site`, na mesma autorização.
- Abrir, reabrir, renovar e revogar nas duas homologações publicadas, com toque humano.

## Reversão
1. Remover `link_policy` (e `dfl_site`, se incluído): novos links voltam a ser de uso único.
2. **Revogar os links reutilizáveis já emitidos**: a política fica gravada em cada acesso; remover o campo não os encerra.
3. Conferir que um link revogado mostra o encerramento e não abre.

## Critério de parada
Qualquer mensagem enviada, endereço de produção, dado real ou acesso cruzado: reverter e registrar.
