begin;
-- Store only references and measurements. Existing workspace policies own the text.
create schema if not exists pm_internal;
revoke all on schema pm_internal from public, anon, authenticated;
create table pm_internal.writer (singleton boolean primary key default true check(singleton), digest text not null);
revoke all on pm_internal.writer from public, anon, authenticated;
create function pm_internal.valid_writer() returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select exists(select 1 from pm_internal.writer where digest = encode(sha256(convert_to(
    current_setting('request.headers', true)::jsonb ->> 'x-pm-writer', 'UTF8')), 'hex'))
$$;
revoke all on function pm_internal.valid_writer() from public, anon;
grant usage on schema pm_internal to authenticated;
grant execute on function pm_internal.valid_writer() to authenticated;

create table public.pm_retrieval_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  chat_id uuid not null references public.pm_chats(id) on delete cascade,
  turn_id uuid not null,
  mode text not null check(mode in ('ask','summary','study')),
  outcome text not null check(outcome in ('answered','no_evidence','uncited','interrupted','failed')),
  metrics jsonb not null,
  grades jsonb not null default '{}' check(jsonb_typeof(grades)='object')
);
create index pm_runs_recent on public.pm_retrieval_runs(created_at desc);
create index pm_runs_chat on public.pm_retrieval_runs(chat_id);
alter table public.pm_retrieval_runs enable row level security;
revoke all on public.pm_retrieval_runs from public, anon, authenticated;
grant select, update(grades) on public.pm_retrieval_runs to authenticated;
grant insert(chat_id, turn_id, mode, outcome, metrics) on public.pm_retrieval_runs to authenticated;
create policy pm_trace_insert on public.pm_retrieval_runs for insert to authenticated with check (
  (select pm_internal.valid_writer()) and exists(select 1 from public.pm_chats c where c.id = chat_id)
);
create policy pm_trace_read on public.pm_retrieval_runs for select to authenticated using (
  (select auth.jwt()->'app_metadata'->>'pm_retrieval_admin') = 'true'
);
create policy pm_trace_review on public.pm_retrieval_runs for update to authenticated using (
  (select auth.jwt()->'app_metadata'->>'pm_retrieval_admin') = 'true'
);
notify pgrst, 'reload schema';
commit;
