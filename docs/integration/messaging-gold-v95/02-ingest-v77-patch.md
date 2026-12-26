# dfl-messaging-ingest V76 → V77 (3 edits, nada mais)
1. `ALLOWED_EVENTS`: adicionar `"order.pix_copied"`.
2. `semanticEvents`: adicionar `"order.pix_copied"` (uma mensagem por pedido: `msg-v2__order.pix_copied__<order_id>`).
3. Antes do `if (!sourceEventId ...)`: aceitar `order.pix_copied` somente se
   `Deno.env.get("DFL_BOT_PIX_COPIED_ENABLED")==="true"`, `source==="site"`,
   `payload.pix_copied_v1===true`, `payload.payment_method==="pix"`, `payload.is_paid!==true`,
   `typeof payload.total==="number" && total>0`; senão `403 PIX_COPIED_INVALID_OR_OFF`.
Rollback: reimplantar a V76 (baseline SHA ezbr 881dcea5…a51be).
