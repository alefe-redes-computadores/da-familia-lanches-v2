# DFL — Checkpoint do painel admin (2026-12-18)

Repo `alefe-redes-computadores/da-familia-lanches-v2` · site `dafamilialanches.com.br` · Vercel projeto `dafamilialanches` (deploy automático ao mergear em `main`).
Dono: não técnico, fala português (responder em pt-BR, linguagem simples, sem jargão).

## Regras permanentes (palavras do dono)
"Flags de adicionais seguem OFF, sem escrita em produção, sem criar pedidos, hot dogs pausados, repositórios Entregas/Finance somente leitura, sem custo ou dependência nova."
Também: sem env vars/migrations/operações destrutivas; sem POST em /api/orders em produção; não criar nem ativar `DFL_ADDON_QUANTITY_V1` / `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1`; preservar fotos/ingredientes/preços/promoções; não enfraquecer testes; nunca copiar dados de clientes (nomes/endereços de prints) para repo/PR/memória.
Autonomia: o dono deu "total autonomia" no site e autorizou mergear quando todos os checks passam.

Trailers de commit: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` e `Claude-Session: https://claude.ai/code/session_01SLJ5tn2d59Ct6gLkAboLaq`.
Final de PR: `🤖 Generated with [Claude Code](https://claude.com/claude-code)` + URL da sessão.

## Estado
- Miniaturas (etapas 1–3) já em `main` (#52, #53, #54, #55). Falta o dono rodar o teste no painel (Gestão → Cardápio → "Miniaturas dos produtos" → Preparar prévia → Gravar) DEPOIS do deploy do #55/#56.
- Branch `claude/tender-bohr-fofexf`, PR #56 aberto, ~17 commits à frente de `main`, NÃO mergeado. Último gate completo: 90/90 passando (antes do commit do checkpoint).
- **Vercel Hobby bloqueou deploys** ("Deployment rate limited — retry in 24 hours", 2026-12-17 23:35Z → libera ≈ 2026-12-18 23:36 UTC). Plano: não mergear antes; aguardar CI do PR #56 verde; mergear UMA vez (squash); confirmar deploy de `main` (`gh api repos/alefe-redes-computadores/da-familia-lanches-v2/commits/main/status`); então AVISAR o dono para fazer o teste das miniaturas. Depois conferir `thumbImage` em `https://dafamilialanches.com.br/api/public/catalog` (`products[].data.thumbImage`) e re-medir o peso da home (~4,4 MB antes).
- Cada push na branch cria preview que falha por causa do limite (inofensivo).

## O que o PR #56 contém
- `OrderCard.tsx/.module.css`: fila mais enxuta (até 3 itens de prévia; sem badge "Recebimento não confirmado" na fila; sem mini-cards do inspetor; ações em linha: principal largura total + Detalhes/Imprimir/Cancelar; abas Entrega/Pagamento/Cliente legíveis; endereço 2 linhas).
- `admin-foundation.css`: toasts no topo em ≤640px.
- `useAdminRouteWarmup.ts` + `admin/page.tsx`: aquece rotas `/api/admin/orders/accept|relay|confirm-pix` (GET sem credenciais) para reduzir cold start (1,9 s → ~0,4 s); teste `scripts/test-admin-route-warmup.cjs`.
- `CatalogAdmin.tsx/.module.css`: sem blocos duplicados, filtros/ordenar/ações mais curtos, abas no mobile, editor mais curto.
- `StoreOperationAdmin.tsx`: Vigência/Título/Texto de apoio com `AdminChoiceSelect`.
- `admin-ui.css`: regra global `[data-admin-ui] select{background-size:5px 5px,5px 5px!important;background-repeat:no-repeat!important}` (corrige campos amarelos).
- `scripts/dev-visual-harness/` (novo, só dev, não é gate): renderiza telas com dados falsos (ver README).

## Como rodar os gates
- `npm ci` num ambiente novo.
- Lista de gates: tudo que é `node scripts/*.cjs|mjs` em `.github/workflows/site-sales-protection.yml` e `r85-site-hermetic-lab.yml` (90 hoje).
- Rodar com `CI=true`, `RUNNER_TEMP=<pasta com dfl-platform-browser/node_modules contendo esbuild + playwright (symlink do playwright GLOBAL, ex.: /opt/node22/lib/node_modules/playwright)>`, `NODE_PATH=$PWD/node_modules:$(npm root -g)`. O playwright instalado via npm local NÃO casa com o Chromium pré-instalado → 21 gates de browser falham.
- Build: `FIRESTORE_EMULATOR_HOST=127.0.0.1:9 GCLOUD_PROJECT=demo-dfl-ci NEXT_TELEMETRY_DISABLED=1 npm run build`.
- Antes de commitar: `git checkout -- platform-browser-evidence; rm -f AGENTS.md; npx tsc --noEmit; git diff --check`.
- Falhas pré-existentes (ignorar, não são gates): `test-admin-visual-v18.mjs`, `test-site-r35-conversion-care.cjs`, `test-catalog-v44.mjs`.
- NÃO editar `src/components/ui/CatalogImage.tsx` (3 gates leem o arquivo); usar `CatalogThumb`.
- Gates antigos podem ser atualizados quando a mudança é legítima, nunca enfraquecidos.

## Achados do vídeo do painel (versão antiga em produção)
1. Selects amarelos em Loja e horários → "Avisos temporários" — CORRIGIDO no PR #56.
2. Cardápio: abas cortadas, filtros truncados, contagens repetidas, 3 botões empilhados — CORRIGIDO no PR #56.
3. Relatórios (Faturamento/Pagamentos/Composição/Mais vendidos): rótulos minúsculos e de baixo contraste (eixos do gráfico Pix/cartão/Dinheiro; legendas SUBTOTAL/TAXAS/DESCONTOS/ACENDADOS/IMEDIATOS/RETIRADAS) — PENDENTE.
4. Campanhas visuais / Central de Campanhas: subtextos e metadados (datas, "Hoje em Brasília", "Tema após salvar") com baixo contraste; editor muito longo — PENDENTE.
5. Loja e horários: legendas apagadas em "Controle / Modo de funcionamento", aviso "Estado publicado na nuvem", página muito longa — PENDENTE.
6. Fidelidade, Cupons, Central de mídia, Mensageria, Notificações, acesso rápido, "Trocar ferramenta": ok em geral; texto secundário pequeno/apagado se repete.
7. Tema recorrente: texto secundário pequeno e de baixo contraste nos painéis de Gestão + páginas muito altas.

## Lista de ajustes a fazer (ordem sugerida)
a) Selects nativos restantes: `R34MessagingAuditCard.tsx` (×2), `ScheduledReminderSettings.tsx`, `VisualCampaignsAdmin.tsx` (×2: Produto, Seleção de imagem) → migrar para `AdminChoiceSelect` ou ao menos verificar visual (já protegidos pela regra global).
b) Contraste/tamanho do texto secundário: Relatórios, Campanhas visuais, Loja e horários, Notificações/Mensageria (mín. 12–13 px, cor mais clara no tema escuro).
c) Encurtar páginas longas (Loja e horários, editor de Campanhas) com seções recolhíveis.
d) Reconferir Cardápio/editor depois do deploy com prints do dono.
e) (Opcional/arriscado) paralelizar `transaction.get` sequenciais em `updateOrderStatus`.
f) Reconferir latência de aceitar pedido/toasts depois do deploy (perguntar ao dono qual botão e quantos segundos).

Atenção ao harness: `catalog.cjs` é razoavelmente fiel (tema escuro); `panel.cjs` NÃO é fiel (tema/ordem de CSS diferem) — não decidir CSS só por ele; `ordercard-states.cjs` é fiel para o OrderCard. O teste `scripts/test-guardian-xxxviii-admin-browser.cjs` gera prints reais em `platform-browser-evidence/`.

## Pendências do dono (fora do código)
- Aplicar no painel as 30 descrições (`docs/DFL-DESCRICOES-PAINEL-ADMIN-20261217.md`; Tudibom "2 filés de frango" → "1 filé de frango").
- Decidir o banner de campanha da home (CLS 0,265; correção = renderizar no servidor ou reservar espaço).
- Revisar CSP em modo report-only.
- Rodar o teste das miniaturas após o deploy.
- Se o upload legado não tiver `DFL_GITHUB_TOKEN`, upload devolve GITHUB_UPLOAD_NOT_CONFIGURED (não verificável daqui).
