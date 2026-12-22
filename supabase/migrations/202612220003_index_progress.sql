begin;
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
commit;
