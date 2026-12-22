import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const migration = readFileSync(new URL('../migrations/202612220001_workspace.sql', import.meta.url),'utf8');
const alice = '00000000-0000-4000-8000-000000000001';
const bob = '00000000-0000-4000-8000-000000000002';
const project = '00000000-0000-4000-8000-000000000003';
const embedding = Array(3072).fill(1);
async function run(legacy) {
  const db = new PGlite({extensions:{vector}});
  const rows = async sql => (await db.query(sql)).rows;
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to authenticated;
    grant select, insert on storage.objects to authenticated;
  `);
  if (legacy) await db.exec(`
    create table documents(id int);
    insert into documents values (1);
    grant select on documents to authenticated;
    create function match_documents() returns integer language sql as $$select 1$$;
  `);
  await db.exec(migration);
  await db.exec(readFileSync(new URL('../migrations/202612220002_document_library.sql', import.meta.url), 'utf8'));
  await db.exec(`set role authenticated; set test.uid = '${alice}'`);
  await db.exec(`insert into pm_projects(id,name) values ('${project}','A');
    insert into pm_chats(project_id,title) values ('${project}','one');
    insert into pm_messages(chat_id,role,content) select id,'user','question' from pm_chats;`);
  const indexed = await db.query(`select * from pm_index_document($1,'a.pdf',$2)`, [project, JSON.stringify([{content:'Limit 42',embedding}])]);
  assert.equal(indexed.rows.length,1);
  await db.exec(`insert into storage.objects select 'pm-private', '${alice}/${project}/' || id || '.pdf' from pm_documents;`);
  const search = () => db.query('select * from pm_match_documents($1,5,$2)', [JSON.stringify(embedding),project]);
  assert.equal((await search()).rows.length,1);
  assert.equal((await rows('select * from storage.objects')).length,1);
  await db.exec(`set test.uid = '${bob}'`);
  for (const table of ['pm_projects','pm_chats','pm_messages','pm_documents','pm_document_chunks','storage.objects']) {
    assert.equal((await rows(`select * from ${table}`)).length,0);
  }
  assert.equal((await search()).rows.length,0);
  await assert.rejects(rows(`insert into pm_chats(project_id,title) values ('${project}','x')`),/row-level security/);
  assert.equal((await rows('delete from pm_projects returning id')).length,0);
  await db.exec(`set test.uid = '${alice}'`);
  const insert = `insert into pm_documents(project_id,filename,file_hash,byte_size)
    values ('${project}', 'original.pdf',repeat('e',64),50) returning id`;
  const [doc] = await rows(insert);
  await assert.rejects(rows(insert), /duplicate key/);
  const finished = await db.query('select pm_finish_index($1,$2) as count',
    [doc.id,JSON.stringify([{content:'new',embedding}])]);
  assert.equal(finished.rows[0].count,1);
  assert.equal((await search()).rows.length,2);
  await db.query('delete from pm_documents where id=$1',[doc.id]);
  assert.equal((await search()).rows.length,1);
  if (legacy) {
    await assert.rejects(rows('select * from documents'),/permission denied/);
    await assert.rejects(rows('select match_documents()'),/permission denied/);
    await db.exec('reset role');
    assert.equal((await rows('select * from documents')).length,1);
  }
  await db.exec('reset role');
  await db.exec(readFileSync(new URL('../migrations/202612220003_index_progress.sql', import.meta.url), 'utf8'));
  await db.exec(`set role authenticated; set test.uid = '${alice}'`);
  const [newDoc] = await rows(insert);
  const claim = async run => (await db.query('select pm_claim_index($1,$2) as ok',[newDoc.id,run])).rows[0].ok;
  assert.equal(await claim(alice), true);
  assert.equal(await claim(bob), false);
  const save = (run, offset) => db.query('select pm_save_batch($1,$2,$3,2,$4,$5) as saved',
    [newDoc.id,run,'manifest',offset,JSON.stringify([{page:offset+1,content:'sample',embedding}])]);
  assert.equal((await save(alice,0)).rows[0].saved,1);
  assert.equal((await search()).rows.length,1);
  await db.query("update pm_documents set lease_until=now()-interval '5 minutes' where id=$1", [newDoc.id]);
  assert.equal(await claim(bob),true);
  await assert.rejects(save(alice,1), /Inactive index run/);
  assert.equal((await save(bob,1)).rows[0].saved,2);
  assert.equal((await search()).rows.length,3);
  assert.equal(await claim(alice),false);
  const other = '00000000-0000-4000-8000-000000000004';
  await db.exec(`insert into pm_projects(id,name) values ('${other}','B')`);
  const [second] = await rows(`insert into pm_documents(project_id,filename) values ('${other}','b.pdf') returning id`);
  await db.query('select pm_claim_index($1,$2)', [second.id,alice]);
  await db.query('select pm_save_batch($1,$2,$3,1,0,$4)',
    [second.id,alice,'b',JSON.stringify([{page:2,content:'Limit 99',embedding}])]);
  const otherSearch = await db.query('select * from pm_match_documents($1,5,$2)', [JSON.stringify(embedding),other]);
  assert.deepEqual(otherSearch.rows.map(row => row.content), ['Limit 99']);
  assert.equal(otherSearch.rows[0].metadata.page,2);
  assert.ok((await search()).rows.every(row => row.content !== 'Limit 99'));
  await db.exec('reset role');
  await db.exec(readFileSync(new URL('../migrations/202612220004_chat_turns.sql', import.meta.url), 'utf8'));
  await db.exec(`set role authenticated; set test.uid = '${alice}'`);
  const [chat] = await rows('select id from pm_chats');
  const [chunk] = await rows(`select id from pm_document_chunks where document_id='${newDoc.id}'`);
  const saveTurn = status => db.query('select pm_save_turn($1,$2,$3,$4,$5,$6)',
    [chat.id,alice,'Question','Answer [1]',JSON.stringify([{citation:1,chunk_id:chunk.id}]),status]);
  await saveTurn('interrupted');
  await saveTurn('complete');
  await saveTurn('complete');
  assert.equal((await rows("select * from pm_messages where turn_id is not null and status='complete'")).length,2);
  assert.equal((await rows('select * from pm_message_sources')).length,1);
  await db.query('delete from pm_documents where id=$1',[newDoc.id]);
  assert.equal((await rows('select * from pm_message_sources')).length,0);
  await db.close();
  console.log(legacy ? 'Legacy passed' : 'Fresh passed');
}
try {
  await run(false);
  await run(true);
} catch(error) {
  console.error(error.stack?.slice(0,800), error.message, error.detail, error.where, error.position);
  process.exitCode = 1;
}

