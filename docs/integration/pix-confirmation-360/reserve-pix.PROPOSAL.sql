-- GOLD Pix: apply only after isolated regression and current-definition check.
BEGIN;
CREATE OR REPLACE FUNCTION public.dfl_bot_reserve_send_v1(p_id uuid, p_lock text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
  elsif r.event_type in ('order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.failed','order.cancelled','order.payment_confirmed') then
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
$function$
;
REVOKE ALL ON FUNCTION public.dfl_bot_reserve_send_v1(uuid,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dfl_bot_reserve_send_v1(uuid,text) TO service_role;
COMMIT;
