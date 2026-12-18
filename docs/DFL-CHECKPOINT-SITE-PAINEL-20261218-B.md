# Checkpoint – Site e Painel (18/12/2026, fim da tarde)

Estado: main em e9da32a (PR #60 mergeado, deploy de produção OK).

## Regras permanentes (do dono)
- Responder SEMPRE em português simples, sem jargão. Dono não é técnico. "Total autonomia" no site; pode mergear com checks verdes.
- Flags de adicionais OFF; não criar/ativar DFL_ADDON_QUANTITY_V1 nem NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1.
- Sem escrita em produção, sem criar pedidos (nenhum POST em /api/orders), hot dogs pausados, repositórios Entregas/Finance só leitura, sem custo/dependência nova, sem env vars/migrações.
- Não enfraquecer testes. Não copiar dados de clientes (nomes/endereços de prints) para repo/PR/memória. Preservar fotos, ingredientes, preços, promoções.
- Não editar `src/components/ui/CatalogImage.tsx` (usar `CatalogThumb`).

## Fluxo de trabalho
- Branch `claude/brave-bell-7uzstf`, recriada de origin/main após cada squash; push com `--force-with-lease`. Um PR por assunto.
- Trailers de commit: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` e `Claude-Session: https://claude.ai/code/session_01SLJ5tn2d59Ct6gLkAboLaq`. PR termina com "🤖 Generated with [Claude Code](https://claude.com/claude-code)" + URL da sessão.
- Testes: 91 scripts `node scripts/*.cjs|mjs` listados em `.github/workflows/site-sales-protection.yml` e `r85-site-hermetic-lab.yml` (~3 min). Antes de commitar: `git checkout -- platform-browser-evidence; rm -f AGENTS.md; npx tsc --noEmit; git diff --check`. Falhas antigas conhecidas (fora dos gates): test-admin-visual-v18.mjs, test-site-r35-conversion-care.cjs, test-catalog-v44.mjs, test-site-r37-admin-design.cjs.
- Merge: esperar checks next-build, platform-browser, phone-and-types, Sales Critical → `gh api -X PUT .../pulls/N/merge -f merge_method=squash` → confirmar status `Vercel – dafamilialanches` em commits/<sha>/statuses.
- Vercel Hobby: limite de 100 deploys/24h (erro 402). Se produção ficar bloqueada: `mcp__Vercel__create_deployment` (project dafamilialanches, team team_n2i94Lft51Jjn4eZfNxbw0Us, target production, withLatestCommit). NUNCA promover preview (não tem env de produção).

## Feito hoje (tudo em main)
- PR #56/#57: painel refatorado (fila de pedidos, Cardápio, avisos, selects → AdminChoiceSelect, fonte mínima 12px, seções recolhíveis em Loja, Campanhas, Entregas, Cupons, Fidelidade, Mídia, Mensageria, Notificações, Saúde, Relatórios); reserva do banner na home; frase de loja fechada com agendamento.
- PR #58: gravação de miniaturas retoma após interrupção; cabeçalho mobile (data curta, sem "ETAPA"); sem "Conferir Pix" em pedidos finalizados/cancelados.
- PR #59: miniaturas de fotos antigas .png/.jpg aceitas pelo servidor. Resultado: catálogo 47/47 com miniatura; fotos −85% de peso; home ~0,73 MB de imagens (antes ~4,4 MB).
- PR #60: reserva medida (localStorage `dfl-reserve-v1`) da altura do banner e do aviso "Próximo atendimento". CLS medido ao vivo (celular 390px): 1ª visita 0,35; visitas seguintes 0,10 (antes 0,25).

## Pendências / próximos passos
- Dono vai enviar prints + prompt de PROTÓTIPOS feitos por outro assistente (GPT) para refatorar áreas do painel/site. Usar como referência visual, sem perder funcionalidades, fotos, preços ou regras; respeitar as regras permanentes.
- Pedir print novo do topo do painel mobile (data/botões) e do Cardápio/editor, Cupons, Mensageria, menu principal; perguntar quanto tempo/qual botão para aceitar um pedido.
- Melhorar CLS da 1ª visita (esqueleto → ofertas); editor de Cardápio; fila de pedidos; bottom nav.
- Se o agendamento for desligado, ajustar a frase de loja fechada (`src/lib/storeSchedule.ts`).
- Lembrar o dono: aplicar as 30 descrições no painel (`docs/DFL-DESCRICOES-PAINEL-ADMIN-20261217.md`; Tudibom → "1 filé de frango") e revisar o CSP em modo report-only.
- Plano Pro da Vercel removeria o limite de deploys (decisão de custo é do dono).
