begin;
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
commit;
