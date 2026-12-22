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
