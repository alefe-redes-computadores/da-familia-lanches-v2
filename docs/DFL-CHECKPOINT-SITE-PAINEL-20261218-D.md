# Checkpoint D – Site e Painel (18/12/2026, tarde) — atualização do C

Leia primeiro o **C** (`DFL-CHECKPOINT-SITE-PAINEL-20261218-C.md`) e o **B**. Tudo de regras, autonomia, fluxo de merge, padrão de design e prompt de novo chat continua valendo. Este arquivo só diz o que mudou depois do C.

## Estado
- **Produção (Vercel) está em `3a5bfb8`** (inclui #69 Gestão em grade + Preferências e #70 checkpoint C).
- **Na main, mas ainda NÃO publicado** (a Vercel bloqueou: limite de 100 publicações/dia, erro 402; libera aos poucos): #71 a #79, listados abaixo. Quando liberar, publicar com `mcp__Vercel__create_deployment` (requestBody: `{"name":"dafamilialanches","project":"dafamilialanches","deploymentId":"dpl_6ozo9QH8geWqgvopraxp8iKmSjhq","withLatestCommit":true,"target":"production"}`, teamId `team_n2i94Lft51Jjn4eZfNxbw0Us`) ou pelo painel da Vercel. Não usar o comando alternativo de linha de comando que a Vercel sugere: contorna o limite e o dono não autorizou.
- Antes de publicar, conferir `commits/<sha da main>/statuses` ("Vercel – dafamilialanches").

## PRs deste trecho (todos com testes obrigatórios verdes e mergeados)
| PR | Assunto | O que mudou |
|---|---|---|
| #71 | UX04 linguagem | R29/R34/MSG-M5/R104/Supabase/fallback/ID interno trocados; cartões técnicos em "Diagnóstico avançado" recolhido; teste `ux04-linguagem-operacional` |
| #72 | DV02 Cupons | lista compacta, botão "Criar cupom" no topo, ações no menu ⋮, editor só quando aberto |
| #73 | DV03 Loja | um único cartão de estado (aberta/fechada, modo, "Configuração publicada"); blocos repetidos removidos |
| #74 | DV04 Entregas | resumo no topo (taxa padrão, taxas zeradas); "Alto Colina"/"Alto da Colina" NÃO foram fundidos |
| #75 | DV06 Mensageria | topo enxuto; nenhum envio habilitado |
| #76 | DV07 Notificações | linguagem simples (só texto; a tela continua sendo de preferências do aparelho) |
| #77 | DV08 Saúde | código R41 fora da tela; "consulta pendente" em vez de falso verde; testes r41/r42 ajustados ao novo rótulo |
| #78 | DV09 Mídia | R2/GitHub/hash/rollback viraram "Armazenamento principal/Cópia de segurança"; nada é apagado |
| #79 | DV05 Campanhas | editor por etapas Geral/Visual/Ofertas/Prévia (esconde grupos via `data-step-group`; nenhum campo removido) |
| #80 | docs | este checkpoint D |
| #81 | DV10 Editor de produto | o editor já tinha 4 etapas e prévia ao vivo; removida a etapa duplicada ("1/4 · …"), "ID permanente"→"Código permanente do produto", "servidor"→"sistema"; adicionais seguem OFF |
| #82 | Fidelidade | frase-resumo ao vivo da regra ("A cada N pedidos finalizados, o cliente ganha …"); textos "Admin/documento" trocados; proteção de conflito e salvar preservadas |
Cada um tem teste `scripts/test-admin-*.cjs` registrado em `.github/workflows/site-sales-protection.yml`.

## Testes que já falham na main (não são obrigatórios; falhavam antes)
test-admin-visual-qa-v34-1, test-admin-visual-rebuild-v33, test-site-msg-m3, test-site-r35-conversion-care, test-site-r36-commerce-release-audit, test-site-r37-release-gate, test-admin-finishing-pass-v33-1, test-commercial-ux-final-v1, test-admin-mobile-feedback-v82-1, test-admin-premium-v1, test-site-v85-*, test-site-v86-r4-addon-contract. Não enfraquecer; só corrigir se um PR tocar neles.

## O que falta (em ordem)
1. **Publicar produção** quando a Vercel liberar (acima) e pedir ao dono prints do celular para conferir Cupons, Loja, Entregas, Mensageria, Campanhas, Mídia.
2. ~~Editor de produto e Fidelidade~~ (feitos em #81 e #82). Se quiser ir além no editor de produto (desenho 18): gaveta única com abas e painel de prévia lateral no computador.
3. Campanhas: lista de campanhas mais compacta (cartões com status e período) — o editor por etapas já existe.
4. Mensageria e Notificações: só linguagem foi feita; faltam os desenhos 21/22 completos (lista por pedido, filtros).
5. Responsividade 320–1440 px, busca global (UX08), acessibilidade, CLS 1ª visita (0,35), matriz de cobertura UX01–UX14/DV01–DV10 com evidências.
6. **Push para pedidos de ENTREGA** (hoje só retirada): investigar antes; repositório Entregas é só leitura.

## Prompt sugerido para o chat novo
"Leia docs/DFL-CHECKPOINT-SITE-PAINEL-20261218-D.md, depois o C e o B. Responda em português simples. Tenho total autonomia concedida pelo dono. Verifique a main, tente publicar a produção se a Vercel liberou e continue a lista 'O que falta' na ordem, um PR por assunto, mergeando com checks verdes."
