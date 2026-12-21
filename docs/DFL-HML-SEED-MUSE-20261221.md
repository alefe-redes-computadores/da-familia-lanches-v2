# Homologação do Site (dfl-site-tracking-hml) — seed/reset sintético e acesso do Muse

Sem senhas, tokens ou segredos neste documento.

## O que o ambiente tem
- Cardápio, combos, adicionais e campanhas: vêm do código do Site (cardápio de contingência), não do banco. Representam a loja real, sem dado de cliente.
- Seed sintético no Firebase de homologação (`dfl-finance`): loja aberta (sempre), horários, agendamento, taxas por bairro (incluindo bairro com frete grátis), regra de frete grátis/mínimos, fidelidade, 5 cupons (2 válidos, 3 de erro: inativo, expirado, futuro) e 14 pedidos fictícios (entrega/retirada, Pix/cartão/dinheiro, 7 estados) ligados à conta de cliente de teste.
- Tudo marcado `hmlSynthetic: true`; pedidos `HML-1001…`; e-mails `@exemplo.invalid`.

## Isolamento (provado por código e por teste `scripts/test-hml-seed-gate.cjs`)
- Rota `POST /api/internal/hml-seed` responde 404 por padrão. Só funciona se: `DFL_HML_SEED_ENABLED=1` (variável existe apenas no projeto de homologação) E build de homologação E Firebase do cliente e da credencial admin = `dfl-finance` (identificação positiva; produção `da-familia-lanches` e qualquer outro projeto bloqueados) E nenhuma integração produtiva configurada (Supabase, WhatsApp, bot, mensageria, pagamento, `DFL_SITE_TRACKING_AUTO_*`) E o chamador é administrador autenticado.
- O seed não grava `integration_*`, notificações nem analytics; a rota não faz chamadas de rede.
- Reset apaga somente documentos `hmlSynthetic: true` (+ opcionalmente os pedidos da conta de teste declarada).
- Atenção: o acompanhamento (`/acompanhar`) fica desligado (`DFL_SITE_TRACKING_ENABLED=0`). O código de acompanhamento aponta para o Supabase de produção (ponte de WhatsApp); ligá-lo na homologação exige decisão explícita e isolamento próprio. A etapa "abrir link de acompanhamento" da jornada fica pendente até lá.

## Passos do dono (uma vez)
1. Firebase Console → projeto `dfl-finance` → Firestore Database → aba **Regras** → colar o conteúdo do arquivo `firestore.rules` deste repositório (branch `main`) → **Publicar**.
2. Authentication → Adicionar usuário: criar a conta de cliente de teste (e-mail fictício, senha definida por você). Copiar o **UID** dela.
3. Chamar o seed (ou pedir ao Claude): ação `seed` com `customerUid` = esse UID, autenticado como administrador de teste.
4. Link de bypass para o Muse: Vercel → `dfl-site-tracking-hml` → Settings → Deployment Protection → Protection Bypass for Automation. Entregar ao Muse por canal privado; nunca no chat/documento.

## Uso
`{ "action": "status" }`, `{ "action": "seed", "customerUid": "<uid>" }`, `{ "action": "reset", "includeJourneyOrders": true, "customerUid": "<uid>" }`, `{ "action": "reset", "reseed": true, "customerUid": "<uid>" }`.
