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
 status text not null, locked_by text, locked_at timestamptz, sent_at timestamptz, updated_at timestamptz, provider_message_id text,last_error text, attempts integer not null default 0
);
grant select,update on public.dfl_messaging_outbox to service_role;
create table public.dfl_tracking_provider_attempts_v1(order_key_hmac text primary key,state text not null,requested_at timestamptz not null,updated_at timestamptz);
grant select,insert,update on public.dfl_tracking_provider_attempts_v1 to service_role;
SQL
psql -X -v ON_ERROR_STOP=1 -f docs/integration/bot-sync-360/semantic-reservation.PROPOSAL.sql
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
query(){ psql -X -v ON_ERROR_STOP=1 -Atq -c "set role service_role; select public.dfl_bot_reserve_send_v1('$1'::uuid,'$2');"; }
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
if psql -X -v ON_ERROR_STOP=1 -Atq -c "set role anon; select public.dfl_bot_reserve_send_v1('00000000-0000-4000-8000-000000000007'::uuid,'e');" >"$tmp/anon" 2>&1; then
  echo 'ERROR: anon obtained reservation' >&2; exit 1
fi
test "$(psql -X -Atq -c 'select count(*) from public.dfl_messaging_semantic_fence_v1')" = 1
echo 'BOT-06 POSTGRES PASS: concurrent reservation, legacy receipt, ambiguous state, lock ownership, completion alias and anon denial.'

psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare winner uuid; lock_id text;
begin
 select outbox_id into winner from public.dfl_messaging_semantic_fence_v1 where order_id='site:ORDER_RACE';
 select locked_by into lock_id from public.dfl_messaging_outbox where id=winner;
 if public.dfl_bot_begin_send_v1(winner,'wrong') then raise exception 'bad lock'; end if;
 if not public.dfl_bot_begin_send_v1(winner,lock_id) then raise exception 'begin failed'; end if;
 if public.dfl_bot_begin_send_v1(winner,lock_id) then raise exception 'second begin'; end if;
 if not public.dfl_bot_settle_send_v1(winner,'accepted_by_provider','fixture-receipt') then raise exception 'settle failed'; end if;
 if (select status from public.dfl_messaging_outbox where id=winner)<>'sent' or (select provider_message_id from public.dfl_messaging_outbox where id=winner)<>'fixture-receipt' then raise exception 'atomic receipt mismatch'; end if;
 if public.dfl_bot_settle_send_v1(winner,'delivery_uncertain',null) then raise exception 'receipt overwritten'; end if;
 insert into public.dfl_tracking_provider_attempts_v1(order_key_hmac,state,requested_at) values(repeat('a',64),'delivery_uncertain',clock_timestamp());
 if public.dfl_bot_reserve_send_v1('site:LEGACY_TRACK',repeat('a',64)) <> 'LEGACY_RECEIPT_OR_UNCERTAINTY' then raise exception 'legacy tracking replay'; end if;
 if public.dfl_bot_reserve_send_v1('site:TRACK_ORDER',repeat('b',64)) <> 'RESERVED' then raise exception 'tracking reserve'; end if;
 if public.dfl_bot_reserve_send_v1('site:TRACK_ORDER',repeat('c',64)) <> 'ALREADY_RESERVED' then raise exception 'tracking duplicate'; end if;
 if not public.dfl_bot_settle_tracking_v1(repeat('b',64),'accepted_by_provider','fixture-tracking-receipt') then raise exception 'tracking settle'; end if;
 if (select state from public.dfl_tracking_provider_attempts_v1 where order_key_hmac=repeat('b',64)) <> 'accepted_by_provider' then raise exception 'legacy mirror'; end if;
end $$;
SQL
echo 'BOT-06 STATE PASS: durable begin, accepted receipt, same-order tracking fence, legacy HMAC and atomic mirror.'

psql -X -v ON_ERROR_STOP=1 <<'SQL'
insert into public.dfl_messaging_outbox(id,order_id,event_type,status,locked_by,attempts,provider_message_id,last_error) values
 ('00000000-0000-4000-8000-000000000010','SITE_RECOVERY','order.ready','sent',null,1,'fixture-receipt',null),
 ('00000000-0000-4000-8000-000000000011','SITE_RECOVERY','order.production','dead_letter',null,1,null,'R85_CONTACT_REVISION_CHANGED'),
 ('00000000-0000-4000-8000-000000000012','SITE_RECOVERY','delivery.completed','dead_letter',null,1,null,'R85_PROVIDER_OR_SETTLEMENT_UNCERTAIN_REVIEW'),
 ('00000000-0000-4000-8000-000000000013','SITE_RECOVERY','order.created','pending',null,0,null,null),
 ('00000000-0000-4000-8000-000000000014','SITE_RECOVERY','order.production','processing','recover',1,null,null);
do $$
begin
 if public.dfl_bot_available_stages_v1('site:SITE_RECOVERY',array['order.ready','order.created','order.pickup_completed']) <> array[]::text[] then raise exception 'already queued/sent/uncertain available'; end if;
 if public.dfl_bot_available_stages_v1('site:SITE_RECOVERY',array['order.production']) <> array[]::text[] then raise exception 'processing available'; end if;
 if public.dfl_bot_reserve_send_v1('00000000-0000-4000-8000-000000000014'::uuid,'recover') <> 'RESERVED' then raise exception 'safe pre-provider recovery denied'; end if;
 if not public.dfl_bot_begin_send_v1('00000000-0000-4000-8000-000000000014'::uuid,'recover') then raise exception 'recovery attempt denied'; end if;
 if public.dfl_bot_available_stages_v1('site:SITE_RECOVERY',array['delivery.started','order.ready','order.production']) <> array['delivery.started'] then raise exception 'available stages wrong'; end if;
end $$;
SQL
echo 'BOT AVAILABILITY PASS: sent, queued, uncertain aliases blocked; safe pre-provider recovery and fresh stage.'
