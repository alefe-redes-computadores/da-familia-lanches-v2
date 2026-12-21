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
