#!/usr/bin/env bash
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=fixture-only PGDATABASE=bot_sync_lab
psql -X -v ON_ERROR_STOP=1 -f docs/integration/pix-confirmation-360/reserve-pix.PROPOSAL.sql
psql -X -v ON_ERROR_STOP=1 <<'SQL'
insert into public.dfl_messaging_outbox(id,order_id,event_type,status,locked_by,attempts) values
 ('00000000-0000-4000-8000-000000000021','PIX_RACE','order.payment_confirmed','processing','a',1),
 ('00000000-0000-4000-8000-000000000022','site:PIX_RACE','order.payment_confirmed','processing','b',1);
SQL
query(){ psql -X -v ON_ERROR_STOP=1 -Atq -c "set role service_role; select public.dfl_bot_reserve_send_v1('$1'::uuid,'$2');"; }
tmp="$(mktemp -d)";trap 'rm -rf "$tmp"' EXIT
query 00000000-0000-4000-8000-000000000021 a >"$tmp/a" & p1=$!
query 00000000-0000-4000-8000-000000000022 b >"$tmp/b" & p2=$!
wait "$p1";wait "$p2"
test "$(cat "$tmp/a" "$tmp/b"|sort)" = "$(printf 'ALREADY_RESERVED\nRESERVED')"
test "$(psql -X -Atq -c "select count(*) from public.dfl_messaging_semantic_fence_v1 where order_id='site:PIX_RACE' and stage='order.payment_confirmed'")" = 1
echo 'GOLD PIX POSTGRES: concurrent cross-source confirmation, one semantic reservation.'
