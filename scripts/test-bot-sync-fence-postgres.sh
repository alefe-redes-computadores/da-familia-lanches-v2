#!/usr/bin/env bash
set -euo pipefail
# Only the disposable CI service is allowed; no external connection string.
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=fixture-only PGDATABASE=bot_sync_lab
psql -X -v ON_ERROR_STOP=1 <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create table public.dfl_messaging_outbox (
 id uuid primary key, order_id text, event_type text not null,
 status text not null, locked_by text, provider_message_id text, attempts integer not null default 0
);
grant select,update on public.dfl_messaging_outbox to service_role;
SQL
psql -X -v ON_ERROR_STOP=1 -f docs/integration/bot-sync-360/semantic-reservation.PROPOSAL.sql
psql -X -v ON_ERROR_STOP=1 <<'SQL'
insert into public.dfl_messaging_outbox(id,order_id,event_type,status,locked_by,attempts,provider_message_id) values
 ('00000000-0000-4000-8000-000000000001','ORDER_RACE','order.ready','processing','a',1,null),
 ('00000000-0000-4000-8000-000000000002','ORDER_RACE','order.ready','processing','b',1,null),
 ('00000000-0000-4000-8000-000000000003','ORDER_LEGACY','delivery.completed','sent',null,1,'fixture-ack'),
 ('00000000-0000-4000-8000-000000000004','ORDER_LEGACY','order.pickup_completed','processing','c',1,null),
 ('00000000-0000-4000-8000-000000000005','ORDER_AMBIGUOUS','order.created','dead_letter',null,1,null),
 ('00000000-0000-4000-8000-000000000006','ORDER_AMBIGUOUS','order.created','processing','d',1,null),
 ('00000000-0000-4000-8000-000000000007','ORDER_MISSING','order.created','processing','e',1,null),
 ('00000000-0000-4000-8000-000000000008',null,'order.created','processing','f',1,null),
 ('00000000-0000-4000-8000-000000000009','ORDER_NOOP','delivery.position_changed','processing','g',1,null);
SQL
query(){ psql -X -v ON_ERROR_STOP=1 -Atq -c "set role service_role; select public.dfl_bot_reserve_send_v1('$1','$2');"; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
query 00000000-0000-4000-8000-000000000001 a >"$tmp/a" &
pid_a=$!
query 00000000-0000-4000-8000-000000000002 b >"$tmp/b" &
pid_b=$!
wait "$pid_a"; wait "$pid_b"
actual="$(cat "$tmp/a" "$tmp/b" | sort)"
test "$actual" = "$(printf 'ALREADY_RESERVED\nRESERVED')"
test "$(query 00000000-0000-4000-8000-000000000004 c)" = LEGACY_RECEIPT_OR_UNCERTAINTY
test "$(query 00000000-0000-4000-8000-000000000006 d)" = LEGACY_RECEIPT_OR_UNCERTAINTY
test "$(query 00000000-0000-4000-8000-000000000007 wrong)" = LOCK_LOST
test "$(query 00000000-0000-4000-8000-000000000008 f)" = ORDER_ID_MISSING
test "$(query 00000000-0000-4000-8000-000000000009 g)" = STAGE_NOT_SENDABLE
test "$(query 00000000-0000-4000-8000-000000000001 a)" = ALREADY_RESERVED
test "$(query 00000000-0000-4000-8000-000000000002 b)" = ALREADY_RESERVED
if psql -X -v ON_ERROR_STOP=1 -Atq -c "set role anon; select public.dfl_bot_reserve_send_v1('00000000-0000-4000-8000-000000000007','e');" >"$tmp/anon" 2>&1; then
  echo 'ERROR: anon obtained reservation' >&2; exit 1
fi
test "$(psql -X -Atq -c 'select count(*) from public.dfl_messaging_semantic_fence_v1')" = 1
echo 'BOT-06 POSTGRES PASS: concurrent reservation, legacy receipt, ambiguous state, lock ownership, completion alias and anon denial.'
