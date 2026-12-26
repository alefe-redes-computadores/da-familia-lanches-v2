# Governança de deployments (Vercel) e prontidão da homologação — 21/12/2026

Sem senhas, tokens ou segredos neste documento.

## 1. Limite e janela
- Plano gratuito: teto de ~100 deployments por janela móvel de 24 h (erro 402 `api-deployments-free-per-day`).
- Auditoria de 21/12 (20/12 15:53 → 21/12 16:23 UTC): 100 registros = o teto. Entregas (`dfl-entregas` + `dfl-entregas-tracking-hml`) = 70+; Site (`dafamilialanches` + `dfl-site-tracking-hml`) = 25; Finance = 6.
- A janela renova sozinha: cada deployment sai da conta 24 h depois de criado. Não é falha da aplicação.

## 2. Causa
1. Um mesmo push gerava preview em dois projetos (produção + homologação) do mesmo repositório.
2. Todo commit de branch (`engineering/*`, `claude/*` no Entregas e Finance) gerava preview, inclusive docs/testes/laboratório.
3. Só o Site tinha `vercel.json` bloqueando `claude/*` e `lab/*`; `engineering/*` não era coberto.

## 3. Intervenção (configuração do projeto na Vercel, "Ignored Build Step"; reversível; sem commit)
| Projeto | Regra |
|---|---|
| `dafamilialanches`, `dfl-entregas`, `dfl-finance` | Só builda a branch `main`, e pula commits que mudam apenas `docs/`, `scripts/`, `.github/` ou `*.md`. |
| `dfl-site-tracking-hml`, `dfl-entregas-tracking-hml` | Só builda quando a mensagem do commit contém `[hml]`. |

Preservado: GitHub Actions, builds Android/assinatura, domínios, variáveis, integrações e proteções SSO. Publicação intencional/emergencial continua pela API (`create_deployment`), que a regra não afeta. Para reverter: limpar "Ignored Build Step" no projeto.
Limitação: o valor anterior do campo não era legível pelas ferramentas; foi sobrescrito.
Para publicar candidata na homologação: incluir `[hml]` na mensagem do commit (ou deployment manual).

## 4. Homologação comportamental (Muse) — estado real
Existente: projetos `dfl-site-tracking-hml` e `dfl-entregas-tracking-hml`, ambos com proteção de login Vercel ("all"); Firebase web exclusivo de homologação (nomes de variáveis de produção do Site não aparecem neles); sem variáveis de Supabase/WhatsApp/pagamento (inspeção por nome, valores não decifrados); flags de rastreamento marcadas OFF "até E2E controlado"; laboratório local com emulador e seed (`tools/admin-local`).
**Não liberado:** o isolamento não foi provado tecnicamente (não confirmei que o Firebase de homologação difere do de produção por valor, nem testei a jornada), o acesso do Muse exige bypass de proteção (decisão do dono) e as contas fictícias/seed/reset da homologação hospedada não foram criados. Nenhum pedido, mensagem ou cobrança foi gerado.
Próximo passo exige GO do dono: criar contas fictícias, seed/reset no Firebase de homologação, provar isolamento, entregar acesso seguro ao Muse.

## 5. Fechamento da governança (verificações de 21/12, após o merge 2a94cbc)
- **O Ignored Build Step evita a franquia?** Não de forma comprovada. A Vercel cria o registro do deployment e só depois cancela (deployment `dpl_GUXH…` do commit 2a94cbc: fonte `git`, estado CANCELED em ~8 s, `errorLink` = ignored-build-step). Ele poupa tempo de build e evita publicar, mas **o registro é criado**; a documentação consultada não afirma que esse registro fica fora do teto diário. Ficou como "não confirmado".
- **Por que 2a94cbc "iniciou build"?** Porque a Vercel sempre cria o deployment antes de rodar o passo de ignorar. Nos dois projetos (Site e Site-HML) o resultado foi CANCELED, sem build nem publicação: a regra funcionou, o registro é que existe.
- **Filtro anterior à criação?** Só `git.deploymentEnabled` (vercel.json), que filtra por **nome de branch**, não por arquivo nem mensagem. Não aplicado para `main`/`engineering/*`: o vercel.json é compartilhado pelos projetos de produção e de homologação do mesmo repositório e bloquearia também a homologação `[hml]`. Já existe bloqueio de `claude/*` e `lab/*` no Site. Alternativa estrutural (fora do escopo, exige decisão do dono): separar homologação em repositório/branch própria ou desligar a integração Git e publicar só por API/Actions.
- **VAULT:** projeto `vault-app` sem nenhum deployment desde 19/12; não consome a franquia hoje. Nenhuma configuração dele foi alterada (engenharia do Gemini preservada). Política recomendada se um dia consumir: mesma regra de branch `main` (produção) do item 3, aplicada pelo responsável do projeto.

## 6. Homologação — achado de isolamento (bloqueia a liberação)
- O Site-HML e o Entregas-HML usam o Firebase web com **project ID técnico `dfl-finance`** (identificador público, comentado como "reaproveitado, display name DFL Tracking Homologação"). Isso é diferente do Firebase do Site de produção (`da-familia-lanches`).
- O app **Finance** de produção também usa Firebase (login Google) com o ID guardado como variável *sensitive*, **ilegível** para mim. Não consigo provar que o Firebase de homologação **não** é o mesmo do Finance. Se for, contas de teste da homologação conviveriam com os usuários reais do Finance.
- Também não há credencial administrativa do Firebase de homologação disponível para criar contas/seed hospedados, e a jornada exige o acesso protegido por login Vercel (bypass é decisão do dono).
- Por isso **nenhuma conta, seed ou pedido foi criado** e o ambiente **não foi liberado ao Muse**.
- Para destravar (ações do dono, sem custo): (1) no console do Firebase, confirmar se o projeto de ID `dfl-finance` é o mesmo usado pelo app Finance; se for, criar um projeto Firebase novo só de homologação e trocar as variáveis `NEXT_PUBLIC_FIREBASE_*` dos dois projetos HML; (2) autorizar o acesso de teste do Muse por link de bypass gerado na Vercel e entregue fora do chat; (3) então executar contas fictícias, seed/reset e a jornada piloto.

## 7. Isolamento da homologação — conferência do dono (21/12, console do Firebase, projeto `dfl-finance`)
- Firestore: apenas `public_materialized`, `tracking_rate_limits_v1`, `tracking_replay_nonces_v1` (coleções do sistema de acompanhamento HML; sem pedidos, clientes ou dados financeiros).
- Authentication: sem usuários de clientes; apenas 2 contas do próprio dono, nunca usadas.
- Conclusão: o Firebase de homologação é um projeto limpo e separado do Site de produção (`da-familia-lanches`). Evidência vinda de conferência visual do dono; não há prova técnica independente de qual Firebase o login do Finance usa (campo ilegível), mas nada do Finance aparece nesse projeto.
- Pendências para liberar o Muse: criar contas fictícias (cliente e administrador) por canal seguro, seed/reset hospedado, link de bypass da Vercel entregue fora do chat, e rodar a jornada piloto. Nada disso foi feito ainda.

## 8. Correção (21/12): o navegador da HML usava o Firebase de produção
Ao implementar o Centro de Homologação constatou-se que `src/lib/firebaseAuth.ts` tinha o Firebase de produção fixo no código; as variáveis `NEXT_PUBLIC_FIREBASE_*` da HML não eram lidas. A conclusão de isolamento da seção 7 valia só para o servidor/banco `dfl-finance`; o navegador da candidata anterior da HML (commit 232515d) apontava para produção. Corrigido na candidata seguinte (seletor fail-closed `firebaseConfigSelect.ts`, produção inalterada sem a marca HML). Nenhum seed foi executado antes da correção.
