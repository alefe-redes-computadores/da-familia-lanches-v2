# DFL Site — checkpoint para novo chat (17/12/2026, parte B)

Repositório `alefe-redes-computadores/da-familia-lanches-v2`. Produção: `dafamilialanches.com.br` (Vercel, projeto `dafamilialanches`, deploy automático ao mergear em `main`). Dono (proprietário, fala português) deu **total autonomia no site** e autorizou mergear quando os checks passam.

## Como começar o novo chat
1. Ler este arquivo e `docs/DFL-CHECKPOINT-*.md` anteriores se existirem.
2. `git fetch origin main && git checkout -B claude/tender-bohr-fofexf origin/main` (a branch de trabalho é sempre resetada para a `main` antes de cada trabalho novo; só se empurra para `claude/tender-bohr-fofexf`).
3. Rodar os gates (ver "Verificação") antes de qualquer PR.

## Restrições permanentes (não negociar)
- Flags `DFL_ADDON_QUANTITY_V1` e `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1` ficam **desligadas** (não existem na Vercel; ausência = desligado). O dono disse: "Não crie nem ative as flags neste momento."
- Sem variáveis de ambiente de produção novas, sem migrações, sem operações destrutivas, sem custo extra, sem dependências novas.
- Não escrever no Firestore de produção; não criar pedidos em produção (nada de POST em `/api/orders`).
- Hot dogs ficam `disponivel: false` (pausados). Não reativar.
- Repositórios irmãos `dfl-entregas` e `dfl-finance`: somente leitura.
- Preservar fotos, ingredientes, preços e promoções. Não enfraquecer testes; só evoluí-los quando o contrato muda de verdade.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` e `Claude-Session: https://claude.ai/code/session_01SLJ5tkMmhMpjhnzGmNJ7A9`. Corpo de PR termina com `🤖 Generated with [Claude Code](https://claude.com/claude-code)` e a URL da sessão.
- Rede do sandbox: `dafamilialanches.com.br` e `media.dafamilialanches.com.br` liberados; `apis.google.com` e `static.cloudflareinsights.com` bloqueados (ruído inofensivo).

## O que foi entregue hoje (tudo na `main`)
- #38 contraste AA do modal CX17 e da home, textos de produto (mineiro, natural) no fallback `src/data/products.ts`; #39 doc de flags; #40 cabeçalhos de segurança; #41 CSP em Report-Only com `/api/csp-report`.
- #42/#43 páginas de produto indexáveis: o SEO aceita snapshot do catálogo de até 2 h (`SEO_SNAPSHOT_MAX_AGE_MS`) e o cache revalida a cada 900 s; preload da imagem principal.
- #44 e #45 menos JavaScript: DFL Assist, menu, login/termos/prêmios e cards de pedido carregam sob demanda; o SDK do Firestore saiu da primeira carga (`src/lib/firebaseAuth.ts` só com app+auth, `src/lib/firestoreClient.ts` com `loadFirestore()`; `firebase.ts` continua exportando `app/auth/db` para o resto). Primeira carga gzip: home 345 → 243 KB, produto 330 → 233 KB. O dono testou logado: tudo certo.
- #46 `docs/DFL-DESCRICOES-PAINEL-ADMIN-20261217.md` (30 produtos).
- #47 banner "DFL LAB · prévia premium" removido da edição de combos (laboratório R244–R249 preservado de propósito, sem ponto de entrada).
- #48 JSON-LD `schema.org/Product` nas páginas de produto (só com catálogo confirmado). Um PR seguinte aponta a imagem do schema para o CDN de mídia (ver "Em andamento").

## Números em produção (mobile emulado: Pixel 5, 4G 1,6 Mbps/150 ms, CPU 4x)
- `/lanches/uai` LCP ~4,3 s; `/ofertas-da-familia/familia-uai` ~3,7 s; home ~6,1 s (limitada pela imagem da vitrine). TBT 140–250 ms. CLS home 0,265 (só o banner de campanha), produtos ~0,012.

## Pendências (com dono da decisão)
1. **Descrições em produção (dono):** o catálogo de produção lê do Firestore, então as descrições novas só valem depois de editadas no painel admin. Lista pronta em `docs/DFL-DESCRICOES-PAINEL-ADMIN-20261217.md`. Também: "Itens do detalhe" do Tudibom em produção ainda diz "2 filés de frango"; deve ser 1 (só o Custoso leva filé extra). O dono disse que aplica pelo painel.
2. **Imagens da home pesadas (decisão do dono):** rolando a home, o navegador baixa ~4,4 MB de imagens; miniaturas de 100–126 px usam o arquivo de 1254 px. `media.dafamilialanches.com.br/cdn-cgi/image/...` responde 404 (redimensionamento do Cloudflare não está ligado). Opções: ligar Cloudflare Image Resizing (pode custar) ou gerar miniaturas no envio de mídia (pipeline do admin). Plano técnico completo em `docs/DFL-PLANO-MINIATURAS-20261217.md` (o dono pediu "gera as miniaturas no envio de mídia"; não implementado ainda por mexer no fluxo de fotos e na aposentadoria de mídia: fazer em PR próprio, em 3 etapas).
3. **Banner de campanha da home (CLS 0,265):** a campanha visual carrega depois da hidratação de propósito ("nunca ativar campanha antes de ler a configuração real", para não mostrar promoção pausada). Corrigir exige decidir entre renderizar no servidor com a configuração real ou reservar espaço com dica de visita anterior. Não feito.
4. **CSP:** hoje só Report-Only. Para passar a valer, acompanhar relatórios `[csp-report]` por alguns dias. A Vercel Hobby só retém 1 h de logs; na última checagem, 0 relatórios.
5. **Revisão de código independente:** o dono mandou mergear sem ela.
6. **Pedido de ponta a ponta em produção:** não feito (proibido criar pedido em produção).
7. **Finance:** 3 checks Gate-F (`check-gatef-f1-readonly-contract`, `check-gatef-f2-contracts`, `check-gatef-f2-ledger`) falham por arquivos SQL ausentes no repositório do Finance (`docs/sql-candidates/gate-f-f1-debt-payment-proposal.sql`, `gate-f-f2-consultas-readonly.sql`). Fora do site.
8. **Painel admin:** o dono quer revisar o painel, mas ainda não disse o que incomoda. Mapeado: cartões técnicos R29/R32/R34/Dfl360 já ficam recolhidos em "Ferramentas avançadas"; painéis do Cardápio (Pulso, Central de lançamento, Qualidade) ficam num `<details>`; vários testes históricos (cadeia v88–v90) dependem deles, então remover exige reescrever gates. Pedir prints ou o nome da tela.
9. `test-site-r35-conversion-care.cjs` falha desde antes (não é gate de CI); `test-catalog-v44.mjs` também (check de texto do admin). Não são gates.

## Verificação (como rodar os gates)
- Gates = todos os `node scripts/*.cjs|mjs` listados nos workflows `site-sales-protection.yml` e `r85-site-hermetic-lab.yml`. Última rodada: **88 PASS / 0 FAIL**.
- Regenerar a lista: `grep -hoE "node scripts/[A-Za-z0-9_.-]+\.(cjs|mjs)( [^ ]+)*$|^\s+(- )?run: node scripts/[^ ]+" .github/workflows/site-sales-protection.yml .github/workflows/r85-site-hermetic-lab.yml | sed -E 's/^\s*(- )?(run: )?//' | sort -u`; rodar cada uma com `CI=true`, `RUNNER_TEMP` apontando para uma pasta com `dfl-platform-browser/node_modules` (esbuild + playwright), `NODE_PATH=$PWD/node_modules:$(npm root -g)`.
- Build local: `FIRESTORE_EMULATOR_HOST=127.0.0.1:9 GCLOUD_PROJECT=demo-dfl-ci NEXT_TELEMETRY_DISABLED=1 npm run build`. Para `next start` **não** exportar essas variáveis (trava): `pkill -f next-server; npx next start -p 3111`.
- Antes de commitar: `git checkout -- platform-browser-evidence; rm -f AGENTS.md` (o `next dev` cria um `AGENTS.md`).
- `tsc --noEmit` e `git diff --check` limpos.

## Armadilhas aprendidas
- `src/components/ui/CatalogImage.tsx` não pode ser alterado: três gates (`test-dfl-infrastructure-r3`, `test-dfl-storage-resilience-r1`, `release-gate-catalog-v43`) fazem grep no texto dele. A lógica foi duplicada em `src/lib/catalogImageSource.ts` com teste de paridade.
- `ReactDOM.preload()` em Server Component não vira `<link>` no HTML; usar o elemento `<link rel="preload" as="image">` literal.
- Medição de CLS/LCP varia com o estado da loja (aviso de manutenção aparece tarde). Repetir 3 vezes e comparar a mediana.
- Os fixtures dos testes do navegador mockam módulos pelo caminho `@/...`; ao mover código entre módulos, atualizar o fixture (foi o caso de `rewardExpiry`).
- Vercel MCP: `get_runtime_logs` só retém 1 h no plano Hobby (usar `since: "55m"`).

## Estado final deste chat
- PR #49 ("seo: imagem do schema Product via CDN de mídia") mergeado: `productSchema(product, imageUrl)` usa o mesmo endereço do preload. Nada em andamento; árvore limpa.
- Próximo passo sugerido, em ordem: (1) perguntar se o dono já aplicou as descrições no painel e conferir no catálogo público (`/api/public/catalog`); (2) decidir imagens da home (item 2) e banner (item 3); (3) painel admin (item 8), pedindo prints ao dono.
