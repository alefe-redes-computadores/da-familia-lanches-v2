# ONE DFL — Relatório final consolidado (mensageria comercial do Site)

Escopo: bot comercial do Site + integração com o Entregas. O bot financeiro (dfl-finance) não foi reformulado e nada foi misturado com ele.

## 1. Estado de publicação
| Item | Estado |
|---|---|
| Worker V95, Ingest V77 (Supabase) | No ar |
| Pix copiado (Site, PRs #155 e #158) | No ar, ligado por chave (Vercel e Supabase `DFL_BOT_PIX_COPIED_ENABLED`). Para desligar: apagar a chave nos dois lugares |
| Combos com bebida de verdade (#156, #159), painel (#157, #160), cor da Keeta (#158) | No ar |
| Promo-1 com Coca 310ml (#161) e cores da Mensageria (#162) | Juntados no código, **NÃO publicados** (limite diário da Vercel). Publicar tudo junto quando liberar |
| Entregas PR #33 | Aberto, não juntado. Depende da auditoria do Guardião e da sua homologação física |

## 2. Linha de base × candidato
- Base V94 guardada em `docs/integration/messaging-v94-baseline/`.
- Candidato V95/V77 em `docs/integration/messaging-gold-v95/` (migração, patch do ingest, índice).
- Mudança de comportamento: única mensagem nova "Antecipe seu pagamento" (Pix copiado), desligada por padrão e só liga com a chave. Nada foi retirado.

## 3. Matriz de requisitos (grupos)
- **EN01–EN29 (integração com Entregas):** parte do Site concluída (eventos, consentimento, não duplicar). Numeração manual de pedidos e demais itens do app dependem do PR #33 do Entregas (não publicado). Ainda **sem homologação real**.
- **BM01–BM12 (mensagens):** catálogo candidato feito; BM10 (Pix copiado) com teste automático. Envio real só após seu pedido de teste.
- **V01–V10 (validações):** testes automáticos passaram nos 4 testes obrigatórios em todos os PRs; homologação no WhatsApp real é sua.
- Observação honesta: não refiz item por item nesta resposta; o detalhe fino por código está nos testes e nos PRs #155–#162.

## 4. Evidências de teste
- PRs #155–#162: next-build, platform-browser, phone-and-types e Sales Critical verdes em todos.
- tsc limpo. Testes novos registrados no workflow `site-sales-protection.yml`.
- Painel verificado (celular 412 px e computador 1366 px) em todas as abas: sem rolagem lateral, sem botão sem nome, sem alvo pequeno; busca global ok.
- Falhas que já existiam antes (também falham na base, não causadas por mim): test-messaging-v15-4-completion, test-fin01-bilateral, test-site-r11-assist, test-site-msg-m3, test-site-r64-video-admin, e testes de navegador que precisam de ambiente próprio.

## 5. Desempenho
- Produção (home e produto, celular e computador): CLS 0,000. Páginas `/`, `/admin`, `/api/health` respondem 200.

## 6. Preservação do Finance
- Nenhuma alteração no dfl-finance. Sem credenciais ou filas compartilhadas; credencial financeira nunca usada como reserva do comercial.

## 7. Segurança e regras mantidas
- Nenhuma mensagem de teste a cliente real, nenhum pedido real, nenhum dead letter antigo reativado. Consentimento, idempotência e RLS preservados.
- CLI da Vercel que burla o limite **não** foi usada.

## 8. Pendências (todas dependem de você ou do Entregas)
1. Pedido de teste do Pix copiado (Site, telefone piloto, Pix, copiar a chave → deve chegar UMA mensagem).
2. Teste de push no celular.
3. Homologação real no WhatsApp (seu portão).
4. Entregas: auditoria MASTER, homologação física, APK, juntar o PR #33. Depois, registrar o id do pedido de teste (sem dados pessoais) no PR #33.
5. Publicar na Vercel quando o limite liberar (inclui promo-1 e Mensageria).
6. Apagar o ramo `claude/mensageria-cores-d22` no GitHub (não tenho permissão).
7. Cor da Keeta (#ffd100) é estimada; ajustar se tiver o hex oficial.
