-- PROPOSTA, NÃO APLICADA. Recibos do WhatsApp na trava de envio já existente. Só acrescenta.
alter table public.dfl_messaging_semantic_fence_v1
  add column if not exists receipt_state text check (receipt_state in ('error','server','delivered','read')),
  add column if not exists receipt_at timestamptz;
create index if not exists dfl_messaging_fence_provider_id_idx
  on public.dfl_messaging_semantic_fence_v1 (provider_message_id) where provider_message_id is not null;

-- O recibo só avança: eventos fora de ordem ou repetidos não fazem "lida" voltar a "entregue",
-- e um erro tardio não apaga uma entrega já confirmada.
create or replace function public.dfl_bot_record_receipt_v1(p_provider_id text,p_state text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  rank constant text[] := array['error','server','delivered','read'];
begin
  if p_provider_id is null or length(p_provider_id)<8 or p_state is null or array_position(rank,p_state) is null then return false; end if;
  update public.dfl_messaging_semantic_fence_v1 set receipt_state=p_state,receipt_at=clock_timestamp()
    where provider_message_id=p_provider_id and send_state='accepted_by_provider'
      and coalesce(array_position(rank,receipt_state),0) < array_position(rank,p_state);
  return found;
end;
$$;
revoke all on function public.dfl_bot_record_receipt_v1(text,text) from public,anon,authenticated;
grant execute on function public.dfl_bot_record_receipt_v1(text,text) to service_role;
