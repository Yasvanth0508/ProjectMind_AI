-- One-time migration for a dedicated ProjectMind instance. Back up first.
-- Review legacy table names and RPCs before applying. Existing rows are not reassigned.
begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
grant usage on schema extensions to authenticated;
set local search_path = public, extensions;

do $$
declare
    legacy text;
    routine regprocedure;
begin
    foreach legacy in array array['projects','chats','messages','documents'] loop
        if to_regclass('public.' || legacy) is not null then
            execute format('revoke all on public.%I from public, anon, authenticated', legacy);
            execute format('alter table public.%I enable row level security', legacy);
            execute format('create policy pm_quarantine on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', legacy);
        end if;
    end loop;
    for routine in select oid::regprocedure from pg_proc
        where pronamespace = 'public'::regnamespace and proname = 'match_documents'
    loop
        execute format('revoke execute on function %s from public, anon, authenticated', routine);
    end loop;
end $$;

create table pm_profiles (
    id uuid primary key default auth.uid() references auth.users on delete cascade,
    display_name text not null
);
create table pm_projects (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null default auth.uid() references auth.users on delete cascade,
    name text not null check (btrim(name) <> ''),
    description text not null default '',
    created_at timestamptz not null default now()
);
create index on pm_projects(owner_id, created_at);
create table pm_chats (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references pm_projects on delete cascade,
    title text not null,
    created_at timestamptz not null default now()
);
create index on pm_chats(project_id, created_at);
create table pm_messages (
    id uuid primary key default gen_random_uuid(),
    chat_id uuid not null references pm_chats on delete cascade,
    role text not null check (role in ('user','assistant')),
    content text not null,
    created_at timestamptz not null default now()
);
create index on pm_messages(chat_id, created_at);
create table pm_documents (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references pm_projects on delete cascade,
    filename text not null,
    status text not null default 'pending' check (status in ('pending','ready','failed')),
    created_at timestamptz not null default now()
);
create index on pm_documents(project_id);
create table pm_document_chunks (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references pm_documents on delete cascade,
    chunk_index integer not null,
    page_number integer,
    content text not null,
    embedding vector(3072) not null,
    unique(document_id, chunk_index)
);
create table pm_message_sources (
    message_id uuid references pm_messages on delete cascade,
    chunk_id uuid references pm_document_chunks on delete cascade,
    primary key(message_id, chunk_id)
);

do $$
declare relation text;
begin
    foreach relation in array array['pm_profiles','pm_projects','pm_chats','pm_messages',
        'pm_documents','pm_document_chunks','pm_message_sources'] loop
        execute format('alter table public.%I enable row level security', relation);
        execute format('revoke all on public.%I from public, anon, authenticated', relation);
        execute format('grant select, insert, delete on public.%I to authenticated', relation);
    end loop;
end $$;
grant update(display_name) on pm_profiles to authenticated;
grant update(name, description) on pm_projects to authenticated;
grant update(title) on pm_chats to authenticated;
grant update(status) on pm_documents to authenticated;

-- Subqueries run as the caller: each child requires a visible parent.
create policy own_profile on pm_profiles to authenticated using (id = (select auth.uid()));
create policy own_project on pm_projects to authenticated using (owner_id = (select auth.uid()));
create policy own_chat on pm_chats to authenticated using (
    exists (select from pm_projects p where p.id = project_id));
create policy own_document on pm_documents to authenticated using (
    exists (select from pm_projects p where p.id = project_id));
create policy own_message on pm_messages to authenticated using (
    exists (select from pm_chats c where c.id = chat_id));
create policy own_chunk on pm_document_chunks to authenticated using (
    exists (select from pm_documents d where d.id = document_id));
create policy own_source on pm_message_sources to authenticated using (
    exists (select from pm_messages m join pm_chats c on c.id = m.chat_id
        join pm_documents d on d.project_id = c.project_id
        join pm_document_chunks k on k.document_id = d.id
        where m.id = message_id and k.id = chunk_id));

-- Atomic insert: any bad vector rolls back the document and all its chunks.
create function pm_index_document(p_project uuid, p_filename text, p_chunks jsonb)
returns table(id uuid) language plpgsql security invoker set search_path = pg_catalog, public, extensions as $$
declare new_doc uuid;
begin
    if coalesce(jsonb_array_length(p_chunks), 0) = 0 then
        raise exception 'Document requires chunks';
    end if;
    insert into pm_documents(project_id,filename,status) values(p_project,p_filename,'ready')
        returning pm_documents.id into new_doc;
    return query insert into pm_document_chunks(document_id,chunk_index,content,embedding)
        select new_doc, (n-1)::integer, item->>'content', (item->>'embedding')::vector
        from jsonb_array_elements(p_chunks) with ordinality as data(item,n)
        returning pm_document_chunks.id;
end $$;
create function pm_match_documents(query_embedding vector, match_count integer, filter_project_id uuid)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language sql stable security invoker set search_path = pg_catalog, public, extensions as $$
    select k.id, k.content, jsonb_build_object('filename',d.filename,'document_id',d.id,'page',k.page_number),
        1 - (k.embedding <=> query_embedding)
    from pm_document_chunks k join pm_documents d on k.document_id = d.id
    where d.project_id = filter_project_id and d.status = 'ready'
    order by k.embedding <=> query_embedding limit greatest(0,least(match_count,50))
$$;
revoke execute on function pm_index_document, pm_match_documents from public, anon;
grant execute on function pm_index_document, pm_match_documents to authenticated;

-- Keep even pre-existing permissive policies from granting another user's files.
insert into storage.buckets(id,name,public) values ('pm-private','pm-private',false);
create policy pm_bucket_anon on storage.objects as restrictive for all to anon using (bucket_id <> 'pm-private');
create policy pm_bucket_guard on storage.objects as restrictive for all to authenticated using (
    bucket_id <> 'pm-private' or exists (
        select from pm_documents d where name = auth.uid()::text || '/' || d.project_id::text || '/' || d.id::text || '.pdf'
    )
);
create policy pm_bucket_access on storage.objects for all to authenticated using (bucket_id = 'pm-private');
commit;
