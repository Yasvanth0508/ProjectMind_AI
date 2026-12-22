begin;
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
commit;
