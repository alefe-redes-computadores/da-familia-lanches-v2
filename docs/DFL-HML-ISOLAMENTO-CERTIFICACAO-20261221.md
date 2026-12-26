# Certificação de isolamento — Firebase `dfl-finance` (Homologação)

Estado: **regras certificadas em emulador; isolamento ao vivo ainda NÃO CERTIFICADO** (depende do deploy da HML). A evidência de código e a comparação com a baseline DENY ALL estão fechadas. Nenhum seed, reset, conta ou publicação de regra foi feito.

## 1. Quem usa o Firebase `dfl-finance` (evidência de código)
| Aplicativo | Uso real | Evidência |
|---|---|---|
| Site HML (`dfl-site-tracking-hml`) | Autenticação + Firestore (navegador e Admin) | `src/lib/firebaseConfigSelect.ts`, `src/app/api/internal/hml-seed/route.ts` |
| Entregas HML (`dfl-entregas-tracking-hml`) | Autenticação + Firestore (Admin) | `lib/firebase.ts` lê variáveis; Centro do Acompanhamento (branch do Entregas) |
| Finance (`dfl-finance`, app) | **Nenhum Firestore/Storage/Admin.** Firebase só aparece em `src/lib/firebase.ts` (Auth), arquivo que **nenhum outro arquivo importa**. O login real é Supabase Auth (`src/app/login/page.tsx`: `signInWithPassword`, `signInWithOAuth`). | Busca em todo o repositório (src, worker, supabase, native, docs): nenhuma ocorrência de firestore, firebase-admin, firebaseio ou storage do Firebase; histórico sem `firebase/firestore`. |

Conclusão: o Finance não lê nem grava dados no Firestore de nenhum projeto Firebase. O compartilhamento do projeto `dfl-finance` entre Finance (nominal), Site HML e Entregas HML não coloca dados financeiros ao alcance da homologação. Limite da evidência: as variáveis do Finance na Vercel são *Sensitive* (ilegíveis); não sabemos por ID a que projeto o Firebase morto dele aponta, e isso não altera o risco de dados porque nenhum código o consulta. Não foi gerado link, bypass ou exposição do Finance.

## 2. Segregação dentro do projeto
- Acesso de homologação é sempre pelo servidor (Admin SDK) e só passa pelo gate (`hmlSeedGate`, `hmlTrackingGate`): Firebase do navegador **e** credencial do servidor = `dfl-finance`, projetos produtivos (`da-familia-lanches`, `dfl-painel`) bloqueados, variáveis de envio real/Supabase/pagamento bloqueadas.
- Escrita/limpeza só em coleções permitidas e em documentos com a marca `hmlSynthetic` (Site) ou tenant `DFL_HML_A` + marca (Entregas). Registro de contas de teste: `hml_test_accounts` (somente servidor). Prefixos proibidos: `integration_`, `AdminPushDispatches`, `analytics_`.
- Coleções já existentes no projeto (vistas pelo dono): `public_materialized`, `tracking_rate_limits_v1`, `tracking_replay_nonces_v1`: do mecanismo de acompanhamento; seed/reset não as tocam.

## 3. Regras do Firestore — comparação definitiva com a baseline
Baseline confirmada pelo proprietário no console (`dfl-finance`, banco `(default)`): **DENY ALL** (`match /{document=**} { allow read, write: if false; }`).
Arquivo a publicar: **`firestore.hml.rules`** (não o `firestore.rules` de produção). Ele é idêntico ao `firestore.rules` da main, exceto a função `isAdmin()`: somente a conta do proprietário **com e-mail verificado** (os outros 5 e-mails administrativos do Site não valem na HML). Teste estático (`test-hml-rules-certificacao.cjs`) trava qualquer outra diferença.
Ampliação em relação ao DENY ALL (e nada além):
- Leitura pública: `settings/*`, `RecompensasConfig/*`, `TaxasDeEntrega/**`, `Catalogo*` e `Cupons` por id (lista só admin). Em HML só há dados fictícios.
- Cliente autenticado: ler os próprios `Pedidos`, `Usuarios/{uid}` (e subcoleções de recompensa/fidelidade do próprio uid), `CuponsUsuarios/{uid}`; criar o próprio `Usuarios/{uid}`; resgatar a própria recompensa.
- Admin (dono): administrar essas coleções e `schedule_slots`, `integration_outbox`, `Entregadores`, `analytics_daily_v2/dimensions` (leitura). Pedidos **não** são criados pelo navegador (só Admin SDK).
- Continuam negadas a todos no navegador: qualquer coleção não listada, incluindo as 3 que já existem (`public_materialized`, `tracking_rate_limits_v1`, `tracking_replay_nonces_v1`), `hml_test_accounts`, `tracking_*`, `analytics_order_state_v2`.
Provas no emulador (projeto demo; `tools/hml-rules-lab`, `RULES_FILE=firestore.hml.rules`): **38 verificações** passaram (as 15 anteriores + 23 complementos: documentos pré-existentes inacessíveis a anônimo, cliente e admin; cliente não altera/apaga pedido, não lê cadastro alheio, não lista pedidos; outros e-mails do Site e e-mail do dono sem verificação não são admin; Admin SDK segue gravando com regras ligadas). O `firestore.rules` de produção também passa 36 (inalterado, não será publicado na HML).
Segurança independente do Admin SDK: seed/reset/Centro dependem do gate do servidor + marca `hmlSynthetic`/tenant, não das regras; as regras só governam o navegador.
**Reversão imediata:** publicar de volta exatamente o texto DENY ALL acima (uma ação no console; o histórico de versões da aba Regras também guarda o anterior). O estado DENY ALL não bloqueia o Admin SDK.
Limites honestos: o teste é de emulador, não do console real; a vitrine pode precisar de ajuste fino de regra só se o teste ao vivo mostrar leitura negada.

### 3.1 Registro de publicação
21/12/2026: o proprietário autorizou e informou ter publicado `firestore.hml.rules` no Firebase `dfl-finance` (banco `(default)`). **Não verificado por este executor** (sem acesso ao console); a prova ao vivo é o estado do Centro `/hml` e os testes de vitrine após o deploy da HML. Reversão: republicar o texto DENY ALL.

### 3.2 Registro do login
21/12/2026: o proprietário informou ter ativado o login Google e autorizado `dfl-site-tracking-hml.vercel.app` e `dfl-entregas-tracking-hml.vercel.app` no Firebase `dfl-finance` (não verificado por este executor). Nenhuma conta fictícia criada.

### 3.3 Evidência ao vivo e reconciliação das coleções (proprietário, 21/12 às 16h40 e 17h13)
Tela `/hml` (versão `ba41cdc7085d`): Preparação pronta; ambiente Homologação isolada (HML); Firebase do servidor **e** do navegador `dfl-finance`; Pedidos/Cupons **não** fictícios 0; sintéticos 0; nenhuma conta cadastrada. Os dois gates de isolamento (credencial do servidor e Firebase do navegador) estão provados ao vivo.
Coleções existentes e sua origem (por código):
| Coleção | Quem grava | Conteúdo | Tocada por seed/reset? |
|---|---|---|---|
| `Usuarios` | Site (perfil do próprio usuário logado: `src/lib/userProfile.ts`, contador `pedidosFeitos` em `/api/orders`) | perfil de quem entrou na HML (hoje: contas do próprio proprietário) | Não (fora da lista de escrita/reset) |
| `public_materialized` | Site (`publicCatalogSnapshot.ts`, documento `catalog_v1`) | snapshot do cardápio público (código + `Catalogo*` vazias) | Não |
| `tracking_replay_nonces_v1`, `tracking_rate_limits_v1` | Entregas HML (`lib/tracking/gate1/security.ts`) | nonces e limites de taxa da ponte S2S (identificadores em hash; sem dado de cliente) | Não |
Conclusão: nenhuma coleção contém dado de cliente real ou financeiro; todas são artefatos dos próprios apps de homologação. `Usuarios` merece atenção: se o proprietário salvou endereço real no perfil, ele é dado pessoal dele (não de cliente) e permanece intocado.

### 3.4 Evidência do seed (proprietário, 21/12 às 17h37)
Versão `ba41cdc7085d`; Pedidos sintéticos **14**, Cupons sintéticos **5**; Pedidos e Cupons **não** fictícios **0**; cinco cenários verdes; conta fictícia cadastrada; Firebase do servidor e do navegador `dfl-finance`. Todos os contadores coincidem com o esperado do seed. Seed executado uma única vez; nenhum reset. Isolamento ao vivo e carga fictícia **certificados**; sem mensagens, cobranças ou Supabase produtivo envolvidos.

## 3.5 Conta de teste no Admin (22/12/2026, ordem do proprietário)
O Muse autentica na HML mas recebia "ACESSO NEGADO". Solução, **só na homologação**:
- Autoridade: documento `hml_admins/{e-mail}` (`active: true/false`) no Firebase `dfl-finance`; só o proprietário grava. Nenhum e-mail de teste fica fixo no código; produção (`firestore.rules`, `storage.rules`, lista de administradores) não mudou.
- Exigências: login Google, e-mail verificado e liberação ativa. Revogar vale na hora.
- A conta lê o Admin e edita os dados **fictícios** (mesmas regras de banco do administrador, dentro da HML). Rotas de servidor que gravam, enviam, cobram ou sobem imagem (aceitar/avisar pedido, Pix, mensagens, push, mídia, catálogo remoto) continuam só para administradores permanentes: para a conta de teste elas respondem "sem permissão".
- O servidor só reconhece a conta se o ambiente for `dfl-finance` e **nenhuma integração produtiva** estiver configurada (senão nega).
- Provas: `scripts/test-hml-admin-teste.cjs` (CI) e `tools/hml-rules-lab` no emulador (50 verificações na HML, 38 na produção). Não testado com a conta real do Muse.

**O que o proprietário precisa fazer, uma vez, depois que a próxima candidata HML for publicada:**
1. Firebase Console → projeto **dfl-finance** → Firestore → Regras: colar o novo `firestore.hml.rules` e publicar. Conferir o nome do projeto antes (nunca no `da-familia-lanches`).
2. Abrir `/hml` com a sua conta → "Contas de teste no Admin" → **Liberar no Admin** (o e-mail do Muse já vem preenchido).
3. Para tirar o acesso: mesma tela → **Retirar acesso**.

## 4. Sequência única das intervenções do dono (nada disto antes do OK expresso)
| # | Projeto / caminho | Finalidade e impacto | Evidência esperada | Reversão |
|---|---|---|---|---|
| 1 | (feito) Baseline DENY ALL confirmada | — | — | — |
| 2 | (feito pelo proprietário em 21/12, não verificado) Mesma tela: Publicar o conteúdo de `firestore.hml.rules` **somente após autorização específica** | Libera o navegador do Site na HML; Admin não muda | Teste de vitrine na HML | Publicar o texto guardado |
| 3 | Firebase `dfl-finance` → Authentication → Método de login: ativar Google; Configurações → Domínios autorizados: `dfl-site-tracking-hml.vercel.app` e `dfl-entregas-tracking-hml.vercel.app` | Permite login na HML | Login Google abre | Remover domínio / desativar Google |
| 4 | Vercel `dfl-entregas-tracking-hml` → Settings → Environment Variables: `DFL_HML_TRACKING_ENABLED=1`; conferir `DFL_TRACKING_GATE1_ACTIVE=1`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED=1`, `DFL_TRACKING_HML_OWNER_OPT_IN=1` (só depois que o executor do Entregas absorver e publicar o Centro) | Liga o Centro do Acompanhamento só na HML | `/hml` do Entregas mostra "Firebase do servidor: dfl-finance" | Remover a variável |
| 5 | Vercel `dfl-site-tracking-hml`: `DFL_SITE_TRACKING_ENABLED=1` (nenhuma `DFL_SITE_TRACKING_AUTO_*`) | Liga `/acompanhar` na HML | Página responde | Voltar a `0` |
| 6 | Site HML `/hml` como admin → conferir "pronta" + os dois projetos `dfl-finance` | Prova ao vivo do isolamento | Tela de estado | — |
| 7 | Cadastrar o UID da conta de teste e "Preparar dados" | Primeira carga fictícia | Contagens sintéticas | "Reset seguro" |
| 8 | Vercel `dfl-site-tracking-hml` → Deployment Protection → Protection Bypass for Automation: gerar e entregar ao Muse por canal privado | Acesso do Muse | Muse abre a HML | Revogar o bypass |
Nunca colar senhas, tokens ou chaves no chat.
