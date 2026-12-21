# Certificação de isolamento — Firebase `dfl-finance` (Homologação)

Estado: **NÃO CERTIFICADO AINDA.** A evidência de código está fechada; faltam a prova ao vivo (depende do deploy da HML) e a comparação com as regras publicadas hoje (depende de um dado que só o console mostra). Nenhum seed, reset, conta ou publicação de regra foi feito.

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

## 3. Regras do Firestore
Seed, reset e Centro do Acompanhamento usam o Admin SDK, que **ignora regras**: a publicação **não é necessária** para eles. Só é necessária para o navegador da vitrine/painel do Site na HML (ler `settings`, `Cupons`, `TaxasDeEntrega`, `RecompensasConfig`; cliente ler o próprio pedido).
Prova no emulador (projeto demo, `tools/hml-rules-lab`): **15 verificações** — positivas (vitrine lê settings e cupom por id; cliente lê o próprio pedido; admin lê pedidos e escreve settings) e negativas (anônimo não escreve; cliente não lê pedido de outro nem cria pedido; ninguém lista cupons sem ser admin; `hml_test_accounts` e coleções do acompanhamento fechadas ao navegador, até para admin; coleção desconhecida negada).
**Comparação com as regras publicadas hoje: pendente** (o texto vigente só aparece no console). Risco conhecido: as 3 coleções existentes não têm regra no arquivo do Site; se o texto vigente liberar leitura pública de alguma, publicar o do Site passaria a negar. Por isso não se substitui nada antes da comparação.
Reversão: antes de publicar, guardar o texto atual (copiar para um arquivo); o console mantém o histórico de versões na aba Regras; reverter = publicar o texto guardado.

## 4. Sequência única das intervenções do dono (nada disto antes do OK expresso)
| # | Projeto / caminho | Finalidade e impacto | Evidência esperada | Reversão |
|---|---|---|---|---|
| 1 | Firebase `dfl-finance` → Firestore → Regras: copiar o texto atual e colar no chat (regras não são segredo) | Permite a comparação; zero impacto | Eu devolvo o diff | — |
| 2 | Mesma tela: Publicar `firestore.rules` do Site **somente após meu OK** | Libera o navegador do Site na HML; Admin não muda | Teste de vitrine na HML | Publicar o texto guardado |
| 3 | Firebase `dfl-finance` → Authentication → Método de login: ativar Google; Configurações → Domínios autorizados: `dfl-site-tracking-hml.vercel.app` e `dfl-entregas-tracking-hml.vercel.app` | Permite login na HML | Login Google abre | Remover domínio / desativar Google |
| 4 | Vercel `dfl-entregas-tracking-hml` → Settings → Environment Variables: `DFL_HML_TRACKING_ENABLED=1`; conferir `DFL_TRACKING_GATE1_ACTIVE=1`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED=1`, `DFL_TRACKING_HML_OWNER_OPT_IN=1` (só depois que o executor do Entregas absorver e publicar o Centro) | Liga o Centro do Acompanhamento só na HML | `/hml` do Entregas mostra "Firebase do servidor: dfl-finance" | Remover a variável |
| 5 | Vercel `dfl-site-tracking-hml`: `DFL_SITE_TRACKING_ENABLED=1` (nenhuma `DFL_SITE_TRACKING_AUTO_*`) | Liga `/acompanhar` na HML | Página responde | Voltar a `0` |
| 6 | Site HML `/hml` como admin → conferir "pronta" + os dois projetos `dfl-finance` | Prova ao vivo do isolamento | Tela de estado | — |
| 7 | Cadastrar o UID da conta de teste e "Preparar dados" | Primeira carga fictícia | Contagens sintéticas | "Reset seguro" |
| 8 | Vercel `dfl-site-tracking-hml` → Deployment Protection → Protection Bypass for Automation: gerar e entregar ao Muse por canal privado | Acesso do Muse | Muse abre a HML | Revogar o bypass |
Nunca colar senhas, tokens ou chaves no chat.
