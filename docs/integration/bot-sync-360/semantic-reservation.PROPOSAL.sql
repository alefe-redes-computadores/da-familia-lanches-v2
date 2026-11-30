-- BOT & SYNC 360 / PROPOSTA. NÃO EXECUTAR EM PRODUÇÃO SEM GO.
-- Laboratório: usar uma base descartável com fixture do schema da outbox.
-- Pré-condição de rollout: interromper TODOS os consumidores antigos, conferir
-- locks/ACKs pendentes, instalar a cerca e ativar somente o worker compatível.
begin;
create table if not exists public.dfl_messaging_semantic_fence_v1 (
  order_id text not null,
  stage text not null,
  outbox_id uuid references public.dfl_messaging_outbox(id) on delete restrict,
  tracking_key_hmac text,
  send_state text not null default 'reserved'
    check (send_state in ('reserved','attempt_started','accepted_by_provider','delivery_uncertain','rejected_by_provider')),
  attempt_started_at timestamptz,
  provider_message_id text,
  reserved_at timestamptz not null default clock_timestamp(),
  check ((outbox_id is not null) <> (tracking_key_hmac is not null)),
  primary key (order_id, stage),
  unique (outbox_id),
  unique (tracking_key_hmac)
);
alter table public.dfl_messaging_semantic_fence_v1 enable row level security;
revoke all on public.dfl_messaging_semantic_fence_v1 from public, anon, authenticated;
grant select,insert,update on public.dfl_messaging_semantic_fence_v1 to service_role;

create or replace function public.dfl_bot_reserve_send_v1(p_id uuid,p_lock text)
returns text language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  r public.dfl_messaging_outbox%rowtype;
  v_stage text;
  v_events text[];
  v_claimed uuid;
  v_order_key text;
begin
  select * into r from public.dfl_messaging_outbox
    where id=p_id and status='processing' and locked_by=p_lock for update;
  if not found then return 'LOCK_LOST'; end if;
  if r.order_id is null or length(btrim(r.order_id))=0 then return 'ORDER_ID_MISSING'; end if;
  v_order_key := case when r.order_id like 'entregas:%' then r.order_id
    when r.order_id like 'site:%' then r.order_id else 'site:'||r.order_id end;
  -- The existing integration contract must supply the canonical Site order ID
  -- or entregas:<delivery_id>. Never infer identity from phone or display code.
  if r.event_type in ('delivery.completed','order.pickup_completed') then
    v_stage := 'completed';
    v_events := array['delivery.completed','order.pickup_completed'];
  elsif r.event_type in ('order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.failed','order.cancelled') then
    v_stage := r.event_type;
    v_events := array[r.event_type];
  else return 'STAGE_NOT_SENDABLE';
  end if;
  -- The unique primary key is the final concurrency authority.
  -- Legacy accepted / ambiguous rows are not replayed or rewritten.
  if exists(select 1 from public.dfl_messaging_outbox o
      where (case when o.order_id like 'entregas:%' or o.order_id like 'site:%' then o.order_id else 'site:'||o.order_id end)=v_order_key and o.event_type=any(v_events) and o.id<>r.id
      and (o.status='sent' or o.provider_message_id is not null
           or (o.attempts>0 and o.status in ('failed','dead_letter')
             and not (coalesce(o.last_error,'') in ('BOT_CONTACT_CHANGED','R85_CONTACT_REVISION_CHANGED','BOT_RECOVERY_INVALID_OR_OFF','BOT_FENCE_UNAVAILABLE','BOT_FENCE_BLOCKED','BOT_ATTEMPT_BEGIN_BLOCKED','BOT_PAYLOAD_REFRESH_UNCERTAIN')
             and not exists(select 1 from public.dfl_messaging_semantic_fence_v1 x where x.outbox_id=o.id and x.send_state<>'reserved'))))) then
    return 'LEGACY_RECEIPT_OR_UNCERTAINTY';
  end if;
  insert into public.dfl_messaging_semantic_fence_v1(order_id,stage,outbox_id)
    values(v_order_key,v_stage,r.id) on conflict do nothing returning outbox_id into v_claimed;
  if v_claimed is null then
    -- A previously reserved but never begun attempt can be transferred only
    -- after the original lock is closed and an explicit pre-provider failure exists.
    update public.dfl_messaging_semantic_fence_v1 x set outbox_id=r.id,reserved_at=clock_timestamp()
      where x.order_id=v_order_key and x.stage=v_stage and x.send_state='reserved'
      and exists(select 1 from public.dfl_messaging_outbox o where o.id=x.outbox_id and o.status='dead_letter'
        and o.provider_message_id is null and o.last_error in ('BOT_CONTACT_CHANGED','R85_CONTACT_REVISION_CHANGED','BOT_ATTEMPT_BEGIN_BLOCKED','BOT_PAYLOAD_REFRESH_UNCERTAIN'))
      returning outbox_id into v_claimed;
    if v_claimed is null then return 'ALREADY_RESERVED'; end if;
  end if;
  -- A reservation is irrevocable even if the network call never reaches the
  -- provider. Manual reconciliation is necessary; availability is not proof.
  return 'RESERVED';
end;
$$;
revoke all on function public.dfl_bot_reserve_send_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.dfl_bot_reserve_send_v1(uuid,text) to service_role;
-- The outbox lock and the reservation must BOTH still belong to the caller.
-- Once attempt_started is committed, an unknown POST outcome is never replayable.
create or replace function public.dfl_bot_begin_send_v1(p_id uuid,p_lock text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  perform 1 from public.dfl_messaging_outbox where id=p_id and status='processing' and locked_by=p_lock for update;
  if not found then return false; end if;
  update public.dfl_messaging_semantic_fence_v1 set send_state='attempt_started',attempt_started_at=clock_timestamp()
    where outbox_id=p_id and send_state='reserved';
  return found;
end;
$$;
revoke all on function public.dfl_bot_begin_send_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.dfl_bot_begin_send_v1(uuid,text) to service_role;

create or replace function public.dfl_bot_settle_send_v1(p_id uuid,p_state text,p_receipt text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if p_state not in ('accepted_by_provider','delivery_uncertain','rejected_by_provider') or
     (p_state='accepted_by_provider' and (p_receipt is null or length(btrim(p_receipt))=0)) then return false; end if;
  update public.dfl_messaging_semantic_fence_v1 set send_state=p_state,provider_message_id=case when p_state='accepted_by_provider' then p_receipt else null end
    where outbox_id=p_id and send_state='attempt_started';
  if not found then return false; end if;
  -- Same transaction: the receipt and outbox success cannot disagree. An
  -- expired lock may have marked the row for review, but the one-shot fence
  -- identifies the only attempt, so a real late receipt can settle it.
  if p_state='accepted_by_provider' then
    update public.dfl_messaging_outbox set status='sent',sent_at=clock_timestamp(),
      provider_message_id=p_receipt,last_error=null,locked_at=null,locked_by=null,updated_at=clock_timestamp()
      where id=p_id;
    if not found then raise exception 'OUTBOX_RECEIPT_TARGET_MISSING'; end if;
  end if;
  return true;
end;
$$;
revoke all on function public.dfl_bot_settle_send_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.dfl_bot_settle_send_v1(uuid,text,text) to service_role;

-- Direct ephemeral tracking handoff uses the SAME semantic ledger.
-- tracking.initial is a separate stage from order.created (commercial receipt).
-- Preserve legacy HMAC reservation; NEVER store link/token/phone.
create or replace function public.dfl_bot_reserve_send_v1(p_order_key text,p_tracking_key text)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_claimed text;
begin
  if p_order_key is null or p_tracking_key is null or
     p_order_key !~ '^(site:[A-Za-z0-9_-]{8,80}|entregas:dfl-[A-Za-z0-9-]{12,75})$' or
     p_tracking_key !~ '^[a-f0-9]{64}$' then return 'INVALID_TRACKING_ID'; end if;
  -- Legacy records have no plaintext order ID; the old HMAC must be preserved.
  if exists(select 1 from public.dfl_tracking_provider_attempts_v1 where order_key_hmac=p_tracking_key)
    then return 'LEGACY_RECEIPT_OR_UNCERTAINTY'; end if;
  insert into public.dfl_messaging_semantic_fence_v1(order_id,stage,tracking_key_hmac,send_state,attempt_started_at)
    values(p_order_key,'tracking.initial',p_tracking_key,'attempt_started',clock_timestamp())
    on conflict do nothing returning tracking_key_hmac into v_claimed;
  if v_claimed is null then return 'ALREADY_RESERVED'; end if;
  insert into public.dfl_tracking_provider_attempts_v1(order_key_hmac,state,requested_at)
    values(p_tracking_key,'reserved',clock_timestamp());
  return 'RESERVED';
end;
$$;
revoke all on function public.dfl_bot_reserve_send_v1(text,text) from public,anon,authenticated;
grant execute on function public.dfl_bot_reserve_send_v1(text,text) to service_role;

create or replace function public.dfl_bot_settle_tracking_v1(p_tracking_key text,p_state text,p_receipt text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  if p_state not in ('accepted_by_provider','delivery_uncertain','rejected_by_provider') or
     (p_state='accepted_by_provider' and (p_receipt is null or length(btrim(p_receipt))=0)) then return false; end if;
  update public.dfl_messaging_semantic_fence_v1 set send_state=p_state,provider_message_id=case when p_state='accepted_by_provider' then p_receipt else null end
    where tracking_key_hmac=p_tracking_key and send_state='attempt_started';
  if not found then return false; end if;
  update public.dfl_tracking_provider_attempts_v1 set state=p_state,updated_at=clock_timestamp()
    where order_key_hmac=p_tracking_key and state='reserved';
  if not found then raise exception 'TRACKING_LEGACY_SETTLEMENT_MISSING'; end if;
  return true;
end;
$$;
revoke all on function public.dfl_bot_settle_tracking_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.dfl_bot_settle_tracking_v1(text,text,text) to service_role;
-- Read-only eligibility: no recipient, receipt, or payload is returned.
-- Unknown/legacy attempts are intentionally excluded, not inferred unsent.
create or replace function public.dfl_bot_available_stages_v1(p_order_key text,p_events text[])
returns text[] language sql stable security invoker set search_path=pg_catalog,public as $$
 select coalesce(array_agg(e order by e),array[]::text[]) from unnest(p_events) e
 where p_order_key ~ '^(site:[A-Za-z0-9_-]{8,160}|entregas:dfl-[A-Za-z0-9-]{12,120})$'
 and e in ('order.created','order.production','order.ready','order.pickup_completed','delivery.started','delivery.next_stop','delivery.completed')
 and not exists(select 1 from public.dfl_messaging_semantic_fence_v1 f
   where f.order_id=p_order_key and f.stage=case when e in ('order.pickup_completed','delivery.completed') then 'completed' else e end
   and (f.send_state<>'reserved' or not exists(select 1 from public.dfl_messaging_outbox o where o.id=f.outbox_id
     and o.status='dead_letter' and o.provider_message_id is null
     and o.last_error in ('BOT_CONTACT_CHANGED','R85_CONTACT_REVISION_CHANGED','BOT_ATTEMPT_BEGIN_BLOCKED','BOT_PAYLOAD_REFRESH_UNCERTAIN'))))
 and not exists(select 1 from public.dfl_messaging_outbox o
   where (case when o.order_id like 'entregas:%' or o.order_id like 'site:%' then o.order_id else 'site:'||o.order_id end)=p_order_key
   and (o.event_type=e or (e in ('delivery.completed','order.pickup_completed') and o.event_type in ('delivery.completed','order.pickup_completed')))
   and (o.status in ('pending','processing','sent') or o.provider_message_id is not null
      or (o.attempts>0 and o.status in ('failed','dead_letter') and coalesce(o.last_error,'') not in
        ('BOT_CONTACT_CHANGED','R85_CONTACT_REVISION_CHANGED','BOT_RECOVERY_INVALID_OR_OFF','BOT_FENCE_UNAVAILABLE','BOT_FENCE_BLOCKED','BOT_ATTEMPT_BEGIN_BLOCKED','BOT_PAYLOAD_REFRESH_UNCERTAIN'))));
$$;
revoke all on function public.dfl_bot_available_stages_v1(text,text[]) from public,anon,authenticated;
grant execute on function public.dfl_bot_available_stages_v1(text,text[]) to service_role;
commit;
-- Rollback is NOT a drop while any provider outcomes remain ambiguous.
-- Disable the candidate consumer first. Preserve the fence for reconciliation.
