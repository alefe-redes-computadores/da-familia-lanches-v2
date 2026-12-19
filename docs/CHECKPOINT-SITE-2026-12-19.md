# CHECKPOINT — Site / Painel (19/12/2026) — para colar no chat novo

Dono: Álefe (não técnico). Responder SEMPRE em português simples, sem jargão.
Repositório: `alefe-redes-computadores/da-familia-lanches-v2`. Branch de trabalho: `claude/bold-wozniak-tgp4mw` (sempre recriar a partir de `origin/main`).

## Estado de produção
- Publicado e READY: deploy `dpl_BAtiPeJAKR1vv9zQ1hNQV3Ut4vpB`, commit `b7d576d` (main), aliases dafamilialanches.com.br, www, admin.
- Base para próximas publicações (redeploy): `deploymentId` = `dpl_BAtiPeJAKR1vv9zQ1hNQV3Ut4vpB`, `withLatestCommit:true`, `target:production`, `teamId team_n2i94Lft51Jjn4eZfNxbw0Us`, nome/projeto `dafamilialanches`. Limite Vercel: 100 publicações/dia (erro 402 = esperar; janela deslizante). NUNCA usar a CLI da Vercel que contorna o limite.
- Push de clientes ATIVADO em produção (chave `DFL_CUSTOMER_PUSH_ENABLED`="true", autorizado pelo dono). Teste físico ponta a ponta ainda não feito (precisa pedido de entrega real do dono, logado, notificações permitidas; iPhone só com site instalado na tela inicial).

## O que foi entregue nesta fase (PRs #140–#154, todos mesclados)
Padronização global de design (identidade de marca no rodapé/campanha/avisos: WhatsApp verde, iFood vermelho, 99Food amarelo `#ffc400`, Keeta amarelo claro `#ffe45c` — cor do Keeta NÃO confirmada pelo dono), aviso padrão `DflNotice` (+ `src/lib/noticeTone.ts`), botão padrão `DflButton` (prop `brand`), página de produto escura única, preferência de e-mail, botões de ação das telas de compra (#152), 5 avisos restantes do painel (#153), emulador local do painel (#154).
Testes novos ficam em `scripts/test-site-pc-customization.cjs` (registrado nos gates).

## Painel local com dados fictícios (para eu ver o admin sem login real)
`tools/admin-local/LEIA-ME.md`: emuladores Firebase (auth+firestore; Java presente; `firebase-tools@13` instalado fora do projeto), seed de 5 pedidos fictícios, build com `NEXT_PUBLIC_DFL_EMULATOR=1`, sessão injetada no IndexedDB por Playwright. Variável NÃO existe em produção. Acesso "só leitura" em produção NÃO foi criado (exigiria 27 rotas + regras do Firestore + dados reais) — opção futura.
Pendente neste painel: percorrer abas Gestão, Mensageria, Saúde da operação, Histórico e Catálogo, listar o que destoa do padrão (lista FECHADA antes de mexer). Script de partida: `admin-tabs2.cjs` no scratchpad falhou ao clicar em abas ocultas (usar o menu visível ou `evaluate` com click).

## Pontos honestos / em aberto
1. "Sobra preta no rodapé": a correção (#153) apenas REDISTRIBUIU a folga (rodapé 22px + folga única de 72px no fim da página, fundo todo preto). O total medido é o mesmo (336px abaixo do último texto com o aviso de cookies visível; 94px sem ele). Eliminou a faixa bege e a folga dupla, mas NÃO reduziu o espaço. Pedir ao dono o print/página exata onde vê o vazio e decidir o tamanho certo (a barra de baixo ocupa ~66px; folga atual 94px).
2. Dono ainda deve: enviar link de campanha ativo (conferir faixa nova ao vivo), confirmar cor do Keeta, fazer teste físico do push, conferir telas internas do painel no celular.
3. Pendências antigas: Kuat/Fanta como componentes dos combos (decisão do dono); CLS 0,13 da página de produto no desktop.
4. Testes legados que já falhavam e NÃO são gate: test-site-r37-admin-design.cjs, test-admin-visual-rebuild-v33.mjs, test-site-v85-1-r7-release-audit.mjs, test-site-v85-1-r1-management-mobile.mjs, test-site-r235-mobile-conversion.cjs, test-site-v86-r4-addon-contract.mjs.
5. Laboratório de navegador do CI (`platform-browser`) monta a página fora do Next: código de cliente não pode usar `process` sem `typeof process !== "undefined"`. Local: `RUNNER_TEMP=<pasta com dfl-platform-browser/node_modules (esbuild+playwright)> node scripts/test-*-browser.cjs`.

## Regras permanentes do dono (resumo)
Autonomia total no painel (refatorar, criar, adicionar biblioteca) com merge liberado após checks obrigatórios (next-build, platform-browser, phone-and-types, Sales Critical). Um PR pequeno por assunto com teste novo. Adicionais múltiplos liberados (mandato PC01–PC12); hot dogs pausados; Entregas/Finance somente leitura neste repositório; sem escrita em produção além das autorizadas; sem criar pedidos reais nem disparar mensagens reais; sem copiar dados de clientes; não editar `CatalogImage.tsx`; não enfraquecer testes (atualizar o que for obsoleto); links `/p/...` nunca visíveis; consistência de design é OBRIGATÓRIA ("não deve só funcionar, tem que ser bonito"); trabalhar com listas de pendências FECHADAS e finitas; reunir mudanças e publicar numa única publicação; não incluir identificador de modelo em commits/PRs; não enviar nome/e-mail do dono a serviços externos; não usar subagentes.

## Fluxo padrão por assunto
`git fetch -q origin main; git checkout -B claude/bold-wozniak-tgp4mw origin/main -q` → trabalhar → `git checkout -- platform-browser-evidence; rm -f AGENTS.md; npx tsc --noEmit; git diff --check` → rodar todos os gates (lista em `gates.txt` do scratchpad; recriar a partir dos testes `scripts/test-*` registrados em `.github/workflows/site-sales-protection.yml`) → commit (termina com Co-Authored-By e Claude-Session) → `git push -q --force-with-lease -u origin claude/bold-wozniak-tgp4mw` → PR via `gh api` → esperar checks (`sleep` ≤118 s) → merge squash → redeploy.

## NOVA TAREFA (recebida no fim deste chat, NÃO iniciada)
Mandato "ONE DFL — ABSOLUTE COMMERCIAL MESSAGING, CONTEXTUAL INTELLIGENCE & RELATIONAL EXPERIENCE 360 GOLD" (bot comercial do Site + integração com Entregas; Finance protegido; Supabase `bwggczkzsqcdeayyysmx`; baseline worker V94 SHA-256 94204fe9…6899; matriz EN01–EN29/BM01–BM12/V01–V10; mensagens com identidade única, Pix contextual, rota, histórico nos cards, recuperação controlada, performance <2 s, homologação real no WhatsApp). O dono deve COLAR o texto integral do mandato no chat novo (ele não está neste arquivo). Observação: envolve os repositórios `dfl-entregas` e `dfl-finance` (hoje só leitura/atachados) e funções do Supabase; pedir/confirmar acesso e anexos (Correções Entregas.zip) no início.
