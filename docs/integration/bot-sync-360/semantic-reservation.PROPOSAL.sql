-- BOT & SYNC 360 / PROPOSTA. NÃO EXECUTAR EM PRODUÇÃO SEM GO.
-- Laboratório: usar uma base descartável com fixture do schema da outbox.
-- Pré-condição de rollout: interromper TODOS os consumidores antigos, conferir
-- locks/ACKs pendentes, instalar a cerca e ativar somente o worker compatível.
begin;
create table public.dfl_messaging_semantic_fence_v1 (
  order_id text not null,
  stage text not null,
  outbox_id uuid not null references public.dfl_messaging_outbox(id) on delete restrict,
  reserved_at timestamptz not null default clock_timestamp(),
  primary key (order_id, stage),
  unique (outbox_id)
);
alter table public.dfl_messaging_semantic_fence_v1 enable row level security;
revoke all on public.dfl_messaging_semantic_fence_v1 from public, anon, authenticated;
grant select,insert on public.dfl_messaging_semantic_fence_v1 to service_role;

create function public.dfl_bot_reserve_send_v1(p_id uuid,p_lock text)
returns text language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  r public.dfl_messaging_outbox%rowtype;
  v_stage text;
  v_events text[];
  v_claimed uuid;
begin
  select * into r from public.dfl_messaging_outbox
    where id=p_id and status='processing' and locked_by=p_lock for update;
  if not found then return 'LOCK_LOST'; end if;
  if r.order_id is null or length(btrim(r.order_id))=0 then return 'ORDER_ID_MISSING'; end if;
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
      where o.order_id=r.order_id and o.event_type=any(v_events) and o.id<>r.id
      and (o.status='sent' or o.provider_message_id is not null
           or (o.attempts>0 and o.status in ('failed','dead_letter')))) then
    return 'LEGACY_RECEIPT_OR_UNCERTAINTY';
  end if;
  insert into public.dfl_messaging_semantic_fence_v1(order_id,stage,outbox_id)
    values(r.order_id,v_stage,r.id) on conflict do nothing returning outbox_id into v_claimed;
  if v_claimed is null then return 'ALREADY_RESERVED'; end if;
  -- A reservation is irrevocable even if the network call never reaches the
  -- provider. Manual reconciliation is necessary; availability is not proof.
  return 'RESERVED';
end;
$$;
revoke all on function public.dfl_bot_reserve_send_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.dfl_bot_reserve_send_v1(uuid,text) to service_role;
commit;
-- Rollback is NOT a drop while any provider outcomes remain ambiguous.
-- Disable the candidate consumer first. Preserve the fence for reconciliation.
