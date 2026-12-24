# Centro de Homologação (HML) — dfl-site-tracking-hml

Ferramenta permanente: reutilizar ao término de cada engenharia ONE. O Muse homologa de forma independente **antes** da homologação final do proprietário. Sem senhas, tokens ou segredos neste documento.

## O que é
Tela `/hml` (só existe no build de homologação; 404 em produção) + rota `POST /api/internal/hml-seed`. Mostra versão/SHA, estado de preparação, projetos Firebase do servidor e do navegador, cenários disponíveis, contas de teste e contagem de dados sintéticos. Ações: preparar dados, restaurar cenários (reset + seed), reset seguro, cadastrar conta de teste.

## Cenários e dados
Cardápio, combos, adicionais e campanhas: do código do Site. Seed sintético (marcado `hmlSynthetic`): loja aberta e horários, agendamento, bairros/frete (inclui frete grátis), mínimos, fidelidade, 5 cupons (2 válidos; inativo, expirado e futuro para testar erros) e 14 pedidos fictícios (entrega/retirada, Pix/cartão/dinheiro, 7 estados), e-mails `@exemplo.invalid`.

## Isolamento (código + teste `scripts/test-hml-seed-gate.cjs`)
- **Navegador:** `src/lib/firebaseConfigSelect.ts`. Achado de 21/12: antes desta candidata o navegador da HML usava o Firebase de **produção** (configuração fixa no código), ignorando as variáveis de homologação. Agora, com `NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION=1`, usa somente o projeto `dfl-finance`; variável incompleta ou de outro projeto **falha fechada** (nunca cai em produção). Sem a marca, produção permanece idêntica.
- **Servidor:** a rota só responde com `DFL_HML_SEED_ENABLED=1` + build HML; senão 404 (antes de qualquer autenticação). Exige administrador autenticado no Firebase da credencial do servidor e identificação positiva de `dfl-finance` no navegador e na credencial; produção/qualquer outro projeto e qualquer integração produtiva configurada (Supabase, WhatsApp, bot, mensageria, pagamento, `DFL_SITE_TRACKING_AUTO_*`) bloqueiam.
- **Reset:** apaga só documentos `hmlSynthetic: true`. Pedidos da jornada só de contas **cadastradas** na coleção `hml_test_accounts` (UID sozinho não basta). Não grava `integration_*`, notificações nem analytics; a rota não faz chamadas de rede.
- Firebase `dfl-finance`: conferência do proprietário (21/12) — Firestore só com coleções de acompanhamento HML e Authentication sem clientes. Não modifica regras nem dados produtivos.

## Acompanhamento do cliente (Site → Admin → Entregas → cliente)
Investigação: o acompanhamento do Site (`/acompanhar`) fala com o Entregas **HML** (já configurado: origem, tenant, chave S2S, cookie) e só usa o Supabase produtivo na entrega por WhatsApp (flags `DFL_SITE_TRACKING_AUTO_*`, desligadas e bloqueadas pelo gate). Caminho isolado recomendado, sem custo: ligar `DFL_SITE_TRACKING_ENABLED=1` somente na HML, manter `AUTO_*` desligadas e emitir o link de teste manualmente no Entregas HML (sem WhatsApp). Falta o botão de emissão manual no Entregas (outra frente) — **não implementado**; nada de acompanhamento foi ligado. Qualquer simulação futura deve ser rotulada como simulada, nunca como integração real homologada.

## Passos do proprietário (em ordem)
1. **Regras do Firestore:** console.firebase.google.com → projeto **dfl-finance** → Firestore Database → Regras → apagar o texto atual, colar o conteúdo de `firestore.hml.rules` (NÃO o `firestore.rules` de produção; ver `DFL-HML-ISOLAMENTO-CERTIFICACAO-20261221.md`; publicado em 21/12) (branch `main` deste repositório) → Publicar.
2. **Login Google no Firebase de homologação:** Authentication → Sign-in method → Google → ativar. Authentication → Settings → Authorized domains → adicionar o domínio da HML (`dfl-site-tracking-hml.vercel.app`).
3. **Conta fictícia de cliente:** use uma conta Google de teste sem dados pessoais. Entre uma vez em `/` da HML com ela (isso a cria no Authentication). Depois, Authentication → Users → copie o **UID** dela.
4. **Administrador de teste:** entre em `/hml` com a sua conta (administrador). Abra `/hml`: o estado deve mostrar "pronta" e os dois projetos `dfl-finance`.
5. **Primeira execução:** no `/hml`, cole o UID → "Cadastrar como conta de homologação" → "Preparar dados" → confira os cenários marcados.
6. **Acesso do Muse:** Vercel → `dfl-site-tracking-hml` → Settings → Deployment Protection → Protection Bypass for Automation → gerar e entregar ao Muse por canal privado (nunca no chat/documento). O Muse usa uma conta Google de teste própria como cliente.


## Identidade do Muse e liberação controlada (21/12)
- O Site só tem login Google. A **identidade do Muse é uma conta Google dedicada a testes, criada pelo proprietário, sem dados pessoais**; ela é a "conta fictícia de cliente" (passos 3 e 5). Credenciais e o bypass da Vercel são entregues ao Muse por canal privado, nunca em chat ou documento.
- Escopo liberado ao Muse nesta etapa: **somente o Site** (vitrine, carrinho, agendamento, benefícios, cupons, pedido fictício e painel de administrador não, pois exige a conta do proprietário). Acompanhamento do pedido segue **desligado** até o Centro do Acompanhamento do Entregas estar publicado (executor do Entregas) e `DFL_SITE_TRACKING_ENABLED=1`.

## Candidata pós-parecer Muse (23/12/2026)

Parecer da candidata ac8bafa: HOLD. Esta candidata trata os achados AUD-01 a AUD-13.

- Catálogo fictício carrega sozinho quando a HML está vazia; pedidos sintéticos antigos com situação fora do padrão são corrigidos na primeira visita (só registros `hmlSynthetic`). Não é preciso repetir seed nem reset.
- Identificação HML em cliente e Admin; canais, mensageria e pagamentos com destinos fictícios; `/hml` em modo leitura para conta de teste liberada.
- Bloqueio imediato de testador: criar `hml_revoked_uids/{UID}` no Firestore `dfl-finance` (só o dono). `active:false` em `hml_admins/{e-mail}` continua valendo.
- Regras: publicar somente a versão cumulativa `firestore.hml.rules` desta candidata (Site + Entregas). Nunca a versão anterior nem o bloco do Entregas sozinho. Produção (`firestore.rules`) inalterada.
- "Revisar itens" fica indisponível, com aviso, enquanto o Entregas publicado não tiver a capacidade; nenhum pedido é alterado.
- Publicação em produção (quando autorizada): o Site pode ir antes ou depois do Entregas. O evento de pedido novo do Site atual e do candidato foi aceito pelos validadores do Entregas atual e candidato em laboratório. "Revisar itens" liga sozinho depois que o Entregas novo estiver no ar. Voltar o Site à versão anterior não exige mudar o Entregas.
- Limite conhecido: produtos cuja linha de detalhe começa com número (ex.: "2 presuntos") não permitem configurar ingrediente removível no Admin. Não alterado.

Candidata consolidada enviada em 23/12/2026 para nova auditoria do Muse (PR #188). Sem merge nem produção.

Publicada na HML: commit 8077f4a, deployment dpl_6nX9xCrGhJLk6rdoQEMyf4aBkB9v (READY), checks obrigatórios verdes. Enquanto a regra cumulativa não for publicada no dfl-finance, a conta de teste não abre o Admin (falha fechada).

## Candidata cumulativa pós-ordem v2 (24/12/2026)

Publicação autorizada pelo proprietário somente na homologação (sem merge nem produção). Parte da `ce24e94` da PR #188.
`firestore.hml.rules` não mudou desde a 8077f4a: nada novo a publicar no `dfl-finance`. Não repetir seed/reset nem gerar outro
segredo. A correção do cardápio fictício (cartaz sem contato real e preço do Bão) roda sozinha na primeira leitura.
Estado de cada item: `docs/DFL-ONE-ADENDOS-23122026.md`.
