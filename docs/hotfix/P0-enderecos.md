# P0: endereços salvos do cliente podiam ser substituídos por um só

**Classificação:** P0 de integridade (Guardian R10, 24/12). Correção isolada pronta. **Não publicada em produção**: exige autorização específica do dono.

**Causa:** Conta e fechamento tratavam perfil ainda não lido (ou leitura falhada) como "nenhum endereço" e gravavam a lista inteira.

**Prova em laboratório** (emulador, leitura de `Usuarios` negada, escrita permitida), sobre `main` 9bea23c:

| Versão | Antes | Depois de "Adicionar endereço" |
|---|---|---|
| produção atual | Rua Um, Rua Dois | Rua Nova |
| com a correção | Rua Um, Rua Dois | Rua Um, Rua Dois (botão não aparece; aviso na tela) |

Só o caminho da Conta foi reproduzido em tela. O fechamento usa a mesma leitura e está protegido pela mesma condição, sem reprodução própria.

**Aplicar:** `git apply docs/hotfix/P0-enderecos-sobre-main-9bea23c.patch` sobre `main`, em branch e PR próprios. Três arquivos, sem mudança de regras, dados ou contratos.
Roteiros do CI local: passam, exceto `test-site-r245-combo-joint.cjs`, que exige o repositório do Entregas ao lado e falha igual sem a correção.
Na Vercel, voltar a versão é a reversão.

**Não sabemos** se algum cliente já foi afetado. Cópia de segurança do banco não foi conferida.
