# DFL Site — Checkpoint de continuidade (2026-12-17)

Branch de trabalho: `claude/tender-bohr-fofexf` — HEAD de código certificado: `99b789f58ec6d7c2c86b818ddf5723c490f511ee`
Repo: `alefe-redes-computadores/da-familia-lanches-v2` · PRs #36 (`engineering/cx01-cx17-post-pr35`) e #37 (`claude/addon-quantity-contract-v1`, base `main`) · produção `main` = `3cd7645d`.

## Estado (≈90%)
- CX01–CX17 implementados em código (CX17 = modal "Personalize seu {produto}").
- Gates locais: 88/88 PASS (18 Chromium), `tsc` OK, `git diff --check` OK, `next build` OK.
- CI remoto (workflow_dispatch) VERDE em `99b789f5`: Sales 50113461119, R85 50113466456.
- Auditoria de contraste AA: 0 falhas em produto, privacidade, termos, atualizações, item-não-encontrado.
- Linha de base de desempenho: `docs/DFL-DESEMPENHO-LINHA-BASE-20261217.md`. Produto CLS 1,017→0,076. Home CLS no sandbox 0,256→0,374 (avisos tardios de status da loja; com avisos ocultos 0,356→0,092). Números relativos (sandbox sem backend).

## Pendente (ordem sugerida)
1. **Contraste do modal CX17** (auditoria feita agora, NÃO corrigida). Falhas AA em `[role=dialog]` (320/375/768), em `/lanches/uai` e `/ofertas-da-familia/familia-uai`:
   - "INGREDIENTES" 4,25 (precisa 4,5)
   - "Adicionais opcionais" 3,54
   - placeholders/textos auxiliares ("Ex.: sem cebola…", "Informe quais lanches e quantos precisam") 3,54
   - contador "0/180" 2,32
   - botão "−" do stepper 2,0 (desabilitado; verificar se é isento) e "R$ 13,99"/"R$ 60,98" 1,0 (provável falso positivo: texto sobre gradiente/CTA amarelo — medir contra o fundo real)
   - preço "R$ 82,00" (familia-uai) 2,85
   Corrigir com tokens `--dfl-muted-on-light:#5f5a52`, `--dfl-gold-on-light:#7a5800`; script: scratchpad `audit-modal.js` (reescrever se sumir: abrir produto → clicar `primaryAction` → varrer `[role=dialog] *`).
2. **CLS da home por avisos tardios** (aviso de manutenção 74px em ~1,5s; aviso do catálogo 87px em ~2s): reservar espaço só se CLS cair de forma medida e sem lacuna em branco. Fonte: `getScheduleShopStatus()` / `getEffectiveShopStatus()` em `src/hooks/useShopStatus.ts` (flag `confirmed`).
3. **Atualizar docs defasados**: `docs/DFL-CX-RECONCILIACAO-HOMOLOGACAO-20261217.md` (CX17 agora tem fonte e está implementado; incluir passo de roteiro para o modal; CI verde em `99b789f5`) e `docs/DFL-CX01-CX17-POST-PR35-20261217.md` (linha CX17; nota "CI remoto não verificado" está obsoleta).
4. Após qualquer mudança de código: `rungates.sh` + `tsc` + `next build` (env do workflow), `git checkout -- platform-browser-evidence`, commit/push na branch, redisparar os 2 workflows:
   `gh api -X POST repos/alefe-redes-computadores/da-familia-lanches-v2/actions/workflows/{site-sales-protection.yml,r85-site-hermetic-lab.yml}/dispatches -f ref=claude/tender-bohr-fofexf`
5. Opcional, só com medição antes/depois: CX15 autenticado (sem login no sandbox), CX10 (tracking, preferências de e-mail), CX14 (modais/home/checkout), LCP da imagem do produto, bundle/CSS, chamadas de API.

## Bloqueios que NÃO se resolvem autonomamente (merge/deploy NÃO autorizados)
- Homologação visual/física do proprietário (notch real, fluxos) — CX07 só simulado (safe-area 47px).
- Revisão independente favorável.
- Flags `DFL_ADDON_QUANTITY_V1` / `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1` seguem OFF (ativar exige autorização específica) — CX02 UI só existe com flag.
- Item 10: base do #37 (manter `main` ou empilhar sobre #36) — decisão do proprietário.
- Compatibilidade com workers não verificada (Entregas ok via bundle + 110 checks; Finance só busca estática).
- Proibido sem autorização: variáveis de produção, flags, migrations, operações destrutivas, custos extras.

## Operação
- Rodar app: `pkill -f next-server; npm run build; npx next start -p 3111` (sempre matar servidor antigo antes de rebuild). Playwright: `NODE_PATH=$PWD/node_modules:$(npm root -g)`, usar `waitUntil:'domcontentloaded'`, runs longas em background.
- Testes de browser reescrevem `platform-browser-evidence/*.png` → restaurar antes de commitar.
- Falhas pré-existentes (não regressões): v85-r1-mobile-product, v85-r5-release-safe, v86-r4-addon-contract, r250/r251/r290, r235-mobile-conversion, r30-premium, v86-r3 guest-quality, vários admin/v85.1; ESLint em `CartModal.tsx` (setState em effect).
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` e `Claude-Session: https://claude.ai/code/session_01SLJ5tj4pCjCpRyuVtX9tjR`. Não criar PR nem comentar no GitHub sem pedido. Repos irmãos (dfl-entregas, dfl-finance) só leitura.

---

## Texto para colar no novo chat

```
Continuação do projeto DFL Site (Da Família Lanches) — repo alefe-redes-computadores/da-familia-lanches-v2. Leia primeiro docs/DFL-CHECKPOINT-20261217.md na branch claude/tender-bohr-fofexf (HEAD 99b789f5) e siga-o.

Contexto: sou o proprietário (autoridade soberana). Vale o mandato já dado: AUTORIZAÇÃO SOBERANA CONDICIONADA (merge dos PRs #36/#37 e deploy só após provar TODAS as condições: CX01–CX17 completos, pendências Guardian MASTER, fidelidade visual, integridade comercial/relacional, compatibilidade do ecossistema DFL, certificação técnica do HEAD final, gates, homologações, revisão independente favorável, zero regressão; CI verde isolado não basta), AUTORIDADE VISUAL E FUNCIONAL GOLD, 360 GOLD (autonomia para melhorias com evidência antes/depois, sem novas dependências/custos) e CX17 Product Customization Experience GOLD. Não autorizado: variáveis de produção, ativar flags, migrations, operações destrutivas, custos. ZERO FALSE GREEN / ZERO REWORK / ZERO REGRESSION. Push só na branch claude/tender-bohr-fofexf; não criar PR nem comentar no GitHub sem eu pedir.

Estado: ~90%. Código CX01–CX17 pronto; 88 gates locais PASS; CI remoto verde em 99b789f5; contraste AA ok nas páginas.

Execute com total autonomia, nesta ordem:
1. Corrigir as falhas de contraste AA do modal CX17 (INGREDIENTES, "Adicionais opcionais", textos auxiliares/placeholder, contador 0/180, stepper "−", preço R$ 82,00 na Família Uai; checar falsos positivos de R$ sobre fundo amarelo) em 320/375/768 com flag OFF e ON; reauditar até 0.
2. Avaliar reserva de espaço dos avisos tardios de status da loja na home; manter só se o CLS cair de forma medida e sem lacuna.
3. Atualizar os dois docs defasados (reconciliação/homologação e matriz CX01–CX17) com CX17 implementado e CI verde.
4. Rodar gates + tsc + build, commit/push na branch, redisparar os 2 workflows e verificar.
5. Entregar o candidato final com roteiro objetivo de homologação e evidências, listando honestamente os bloqueios abertos (homologação do proprietário em aparelho com notch, revisão independente, flags OFF, decisão do item 10 sobre a base do #37, workers não verificados). Não fazer merge/deploy enquanto as condições não forem provadas.
```
