create table public.dfl_platform_reply_v1 (
 contact_hash text not null check(contact_hash ~ '^[a-f0-9]{64}$'),
 shift date not null,
 event_hash text not null check(event_hash ~ '^[a-f0-9]{64}$'),
 received_at timestamptz not null,
 state text not null check(state in ('pending','suppressed','claimed','sending','sent','uncertain')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(contact_hash,shift)
);
alter table public.dfl_platform_reply_v1 enable row level security;
revoke all on public.dfl_platform_reply_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.dfl_platform_reply_v1 to service_role;
create index dfl_platform_reply_v1_created_idx on public.dfl_platform_reply_v1(created_at);
