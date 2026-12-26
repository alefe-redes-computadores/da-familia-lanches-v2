-- BM10-B: allow the new stage 'order.pix_copied' in the send fence.
-- The ONLY change from production is the stage list (marked). Rollback: re-apply
-- the same function without 'order.pix_copied'. No data is touched.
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
  if r.event_type in ('delivery.completed','order.pickup_completed') then
    v_stage := 'completed';
    v_events := array['delivery.completed','order.pickup_completed'];
  elsif r.event_type in ('order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.failed','order.cancelled','order.payment_confirmed','order.pix_copied') then -- CHANGED: + order.pix_copied
    v_stage := r.event_type;
    v_events := array[r.event_type];
  else return 'STAGE_NOT_SENDABLE';
  end if;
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
    update public.dfl_messaging_semantic_fence_v1 x set outbox_id=r.id,reserved_at=clock_timestamp()
      where x.order_id=v_order_key and x.stage=v_stage and x.send_state='reserved'
      and exists(select 1 from public.dfl_messaging_outbox o where o.id=x.outbox_id and o.status='dead_letter'
        and o.provider_message_id is null and o.last_error in ('BOT_CONTACT_CHANGED','R85_CONTACT_REVISION_CHANGED','BOT_ATTEMPT_BEGIN_BLOCKED','BOT_PAYLOAD_REFRESH_UNCERTAIN'))
      returning outbox_id into v_claimed;
    if v_claimed is null then return 'ALREADY_RESERVED'; end if;
  end if;
  return 'RESERVED';
end;
$function$;
