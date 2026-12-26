# Mensageria comercial — publicação de 19/12/2026

Aplicado no Supabase `bwggczkzsqcdeayyysmx` (nada foi ligado nem enviado):
1. Migração `dfl_bot_reserve_send_allow_pix_copied` (arquivo `01-...sql`). Reversão: reaplicar a função sem `'order.pix_copied'`.
2. `dfl-messaging-ingest` V77 (patch em `02-...md`). Reversão: reimplantar a V76 (ezbr 881dcea5…a51be).
3. `dfl-messaging-worker` V95 = `index.ts.txt` desta pasta (verificado byte a byte). Reversão: reimplantar `../messaging-v94-baseline/index.ts.txt` (V94, ezbr 94204fe9…6899).

Ainda DESLIGADO: `DFL_BOT_PIX_COPIED_ENABLED` e `order.pix_copied` em `DFL_MESSAGING_R11_APPROVED_EVENTS` (Site). O código do Site com a projeção está no branch `claude/dazzling-brown-nhjuyu`, ainda não publicado na Vercel.
Homologação real no WhatsApp: pendente (gate do dono).

## Atualização 20/12/2026 — worker (Supabase versão 97)
- Mensagens com mais negrito: itens (`*5x UAI*`), primeira linha do endereço e nome do cliente nas mensagens de produção e de entrega concluída.
- Pedido cadastrado no Entregas com Pix ainda não pago: o recibo ganha o bloco "Quer antecipar o pagamento?" com a chave Pix pública (a mesma que o Site mostra; pode ser trocada pelo segredo opcional `DFL_PIX_KEY_PUBLIC`), o valor e o pedido de comprovante. Pedidos do Site continuam usando o aviso de "Pix copiado".
- Nada mais mudou (travas, filas e consentimento intactos). Código publicado conferido byte a byte com `index.ts.txt`.
- Reversão: reimplantar `index.v95-anterior.ts.txt` (a versão anterior, Supabase 96).
- Teste: `scripts/test-bot-mensagens-negrito-pix-antecipado.cjs`.
