begin;
-- One-time migration for a dedicated ProjectMind instance. Back up first.
-- Review legacy table names and RPCs before applying. Existing rows are not reassigned.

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


set local search_path = public, extensions;
alter table pm_documents
    add column file_hash text check (file_hash ~ '^[0-9a-f]{64}$'),
    add column byte_size integer check (byte_size between 1 and 10485760),
    add constraint pm_project_file unique (project_id, file_hash);

-- Prevent a project cascade from orphaning private objects during concurrent uploads.
alter table pm_documents drop constraint pm_documents_project_id_fkey;
alter table pm_documents add foreign key(project_id) references pm_projects on delete restrict;

create function pm_finish_index(p_document uuid, p_chunks jsonb)
returns integer language plpgsql security invoker set search_path = pg_catalog, public, extensions as $$
declare inserted integer;
begin
    if coalesce(jsonb_array_length(p_chunks),0) = 0 then
        raise exception 'Document requires chunks';
    end if;
    update pm_documents set status = 'ready' where id = p_document and status in ('pending','failed');
    if not found then raise exception 'Document unavailable'; end if;
    insert into pm_document_chunks(document_id,chunk_index,content,embedding)
        select p_document, (n-1)::integer, item->>'content', (item->>'embedding')::vector
        from jsonb_array_elements(p_chunks) with ordinality as data(item,n);
    get diagnostics inserted = row_count;
    return inserted;
end $$;
revoke execute on function pm_finish_index from public, anon;
grant execute on function pm_finish_index to authenticated;


set local search_path = public, extensions;
alter table pm_documents
    add column total_chunks integer not null default 0,
    add column stored_chunks integer not null default 0,
    add column index_run uuid,
    add column lease_until timestamptz,
    add column index_error text,
    add column index_manifest text;
update pm_documents d set total_chunks = counts.n, stored_chunks = counts.n
from (select document_id, count(*) as n from pm_document_chunks group by document_id) counts
where d.id = counts.document_id;
grant update(total_chunks, stored_chunks, index_run, lease_until, index_error, index_manifest)
    on pm_documents to authenticated;

create function pm_claim_index(p_doc uuid, p_run uuid) returns boolean
language plpgsql security invoker set search_path = pg_catalog, public, extensions as $$
begin
    update pm_documents set status='pending', index_run=p_run,
        lease_until=now()+interval '3 minutes', index_error=null
    where id=p_doc and status <> 'ready' and (lease_until is null or lease_until < now());
    return found;
end $$;

create function pm_save_batch(p_doc uuid, p_run uuid, p_manifest text, p_total integer,
    p_start integer, p_batch jsonb) returns integer
language plpgsql security invoker set search_path = pg_catalog, public, extensions as $$
declare
    doc pm_documents%rowtype;
    saved integer;
begin
    select * into doc from pm_documents where id=p_doc and index_run=p_run
        and status='pending' for update;
    if not found then raise exception 'Inactive index run'; end if;
    if p_total <= 0 or p_manifest is null then raise exception 'Empty index'; end if;
    if doc.index_manifest is distinct from p_manifest then
        delete from pm_document_chunks where document_id=p_doc;
        doc.stored_chunks := 0;
    end if;
    if doc.stored_chunks <> p_start or p_start + jsonb_array_length(p_batch) > p_total then
        raise exception 'Invalid batch offset';
    end if;
    insert into pm_document_chunks(document_id,chunk_index,page_number,content,embedding)
        select p_doc,p_start+(n-1)::integer,(item->>'page')::integer,
            item->>'content',(item->>'embedding')::vector
        from jsonb_array_elements(p_batch) with ordinality as data(item,n);
    select count(*) into saved from pm_document_chunks where document_id=p_doc;
    if saved <> p_start + jsonb_array_length(p_batch) then raise exception 'Index count mismatch'; end if;
    update pm_documents set total_chunks=p_total, stored_chunks=saved, index_manifest=p_manifest,
        status=case when saved=p_total then 'ready' else 'pending' end,
        lease_until=case when saved<p_total then now()+interval '3 minutes' end,
        index_run=case when saved<p_total then p_run end
    where id=p_doc;
    return saved;
end $$;
revoke execute on function pm_claim_index, pm_save_batch from public, anon;
grant execute on function pm_claim_index, pm_save_batch to authenticated;
revoke execute on function pm_finish_index, pm_index_document from authenticated;


alter table public.pm_messages
    add column turn_id uuid,
    add column status text not null default 'complete' check(status in ('complete','interrupted')),
    add constraint pm_single_message unique (chat_id, turn_id, role);
alter table public.pm_message_sources add column citation integer;
grant update(content,status) on public.pm_messages to authenticated;

create function public.pm_save_turn(p_chat uuid,p_turn uuid,p_question text,p_answer text,
    p_sources jsonb,p_status text) returns uuid
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare answer_id uuid;
begin
    if p_status='complete' and btrim(p_answer)='' then raise exception 'Empty answer'; end if;
    insert into pm_messages(chat_id,turn_id,role,content,status)
    values(p_chat,p_turn,'user',p_question,p_status)
    on conflict (chat_id,turn_id,role) do nothing;
    perform 1 from pm_messages where chat_id=p_chat and turn_id=p_turn and role='user'
        and content=p_question for update;
    if not found then raise exception 'Turn mismatch'; end if;
    select id into answer_id from pm_messages where chat_id=p_chat and turn_id=p_turn
        and role='assistant' and status='complete';
    if found then return answer_id; end if;
    update pm_messages set status=p_status where chat_id=p_chat and turn_id=p_turn and role='user';
    insert into pm_messages(chat_id,turn_id,role,content,status,created_at)
        values(p_chat,p_turn,'assistant',p_answer,p_status,clock_timestamp())
        on conflict (chat_id,turn_id,role) do update set content=excluded.content,status=excluded.status
        returning id into answer_id;
    if p_status='complete' then
        insert into pm_message_sources(message_id,chunk_id,citation)
            select answer_id,(item->>'chunk_id')::uuid,(item->>'citation')::integer
            from jsonb_array_elements(p_sources) item;
    end if;
    return answer_id;
end $$;
revoke execute on function public.pm_save_turn from public, anon;
grant execute on function public.pm_save_turn to authenticated;

notify pgrst, 'reload schema';
commit;
