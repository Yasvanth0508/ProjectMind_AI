import re
import logging
from time import perf_counter
from app.services.metrics import elapsed
from concurrent.futures import ThreadPoolExecutor
from uuid import UUID
from fastapi import HTTPException

from app.config import settings
from app.db.supabase_client import Workspace
from app.models.chat_model import ChatRequest
from app.services.embedding_service import query_embedding
from app.services.memory_service import get_recent_chat_history

MAX_SOURCES = 8
MAX_CONTEXT_CHARS = 7000
# Scores are ranked relative to the best match: this embedding model puts unrelated text near 0.5
# and relevant text roughly 0.6-0.85, so a single fixed cutoff rejects valid answers.
RELATIVE_WINDOW = 0.1
KEYWORD_WEIGHT = 0.12
FOLLOW_UP = re.compile(
    r"\b(it|its|they|their|this|these|those|that|them|he|she|his|her)\b"
    r"|^(and |what about |how about |why\??$|tell me more|explain in more detail|more detail|elaborate|continue|go on)",
    re.I,
)
OVERVIEW = re.compile(
    r"\b(summar\w*|overview|key points|main points|outline|tl;?dr|what (is|are) (this|these|the) (document|pdf|file)s?"
    r"( about)?|what does (this|the) (document|pdf|file) (say|cover|contain)|describe (this|the) (document|pdf|file))\b",
    re.I,
)
STOPWORDS = set("""a an and are as at be but by can do does for from has have how i in is it me my of on or
please show tell that the their them there these they this to was what when where which who why will with
you your about give list find explain""".split())
NO_DOCUMENTS = "This project has no fully indexed sources yet. Add a source or wait for indexing to finish in Documents, then ask again."


def search_text(question, history):
    if len(question) >= 180 or not (FOLLOW_UP.search(question) or OVERVIEW.search(question)):
        return question
    # A new named summary is independent; generic follow-ups inherit the topic.
    if OVERVIEW.search(question) and keywords(question) - GENERIC and not FOLLOW_UP.search(question):
        return question
    for message in reversed(history):
        prior = message['content']
        if message['role'] == 'user' and prior != question and keywords(prior) - GENERIC:
            return f"{prior[:400]}\nFollow-up: {question}"
    return question


GENERIC = set('summary summarize summarise overview key points main detail more elaborate continue document documents pdf file briefly again follow up'.split())


def keywords(text):
    return {w for w in re.findall(r'[^\W_]+(?:-[^\W_]+)*', text.casefold())
            if w not in STOPWORDS and (len(w) > 1 or w.isdigit() or not w.isascii())}


def select_evidence(rows, floor, query=''):
    terms = keywords(query) - GENERIC
    identifiers = {term for term in terms if any(c.isdigit() for c in term)}
    scored = []
    for row in rows:
        sim = row.get('similarity')
        if sim is None or not -1 <= sim <= 1.00001 or not row['content'].strip():
            continue
        meta = row.get('metadata', {})
        filename = meta.get('filename', '').casefold()
        found = keywords(row['content']) | keywords(filename)
        overlap = len(terms & found) / max(1, len(terms))
        exact = len(identifiers & found) / max(1, len(identifiers))
        named = bool(filename and filename in query.casefold())
        score = sim + KEYWORD_WEIGHT * overlap + .16 * exact + .12 * named
        if score >= floor:
            scored.append((score, row))
    if not scored:
        return []
    scored.sort(key=lambda item: item[0], reverse=True)
    cutoff = scored[0][0] - RELATIVE_WINDOW
    # Prefer a new page on close scores without discarding distinct facts from one page.
    selected = []
    pages = set()
    pool = [(score, row) for score, row in scored if score >= cutoff]

    def page(row):
        meta = row.get('metadata', {})
        return meta.get('document_id'), meta.get('page')

    while pool:
        index = max(range(len(pool)), key=lambda i: pool[i][0] - .04 * (page(pool[i][1]) in pages))
        _, row = pool.pop(index)
        selected.append(row)
        pages.add(page(row))
    return dedupe(selected)


def dedupe(rows):
    seen = set()
    ids = set()
    results = []
    remaining = MAX_CONTEXT_CHARS
    for row in rows:
        content = row['content'].strip()
        key = ' '.join(content.casefold().split())
        if not key or key in seen or row.get('id') in ids or len(content) > remaining:
            continue
        seen.add(key)
        if row.get('id'):
            ids.add(row['id'])
        results.append(row)
        remaining -= len(content)
        if len(results) == MAX_SOURCES or remaining < 150:
            break
    return results


def ready_chunks(ws, project_id):
    return (ws.db.table('pm_document_chunks')
            .select('id,content,page_number,document_id,chunk_index,pm_documents!inner(filename,project_id,status)')
            .eq('pm_documents.project_id', project_id).eq('pm_documents.status', 'ready'))


def candidate(row, similarity=None):
    return {'id': row['id'], 'content': row['content'], 'similarity': similarity,
            'metadata': {'filename': row['pm_documents']['filename'], 'document_id': row['document_id'],
                         'page': row['page_number']}}


def exact_candidates(ws, project_id, query):
    # Only interpolate a bounded alphanumeric token, never raw PostgREST filter syntax.
    anchors = [t for t in keywords(query) if 3 <= len(t) <= 48 and any(c.isdigit() for c in t)]
    if not anchors:
        return []
    anchor = max(anchors, key=lambda s: (len(s), s))
    rows = (ready_chunks(ws, project_id).ilike('content', f'%{anchor}%')
            .order('chunk_index').limit(16).execute().data)
    # This is a lexical prior, not a measured cosine similarity.
    return [dict(candidate(row, .55), path='lexical') for row in rows if anchor in keywords(row['content'])]


def overview_chunks(ws: Workspace, project_id):
    docs = (ws.db.table('pm_documents').select('id,stored_chunks').eq('project_id', project_id)
            .eq('status','ready').order('created_at', desc=True).limit(6).execute().data)
    # Fetch opening, middle and conclusion in one bounded query, not one call per file.
    targets = []
    for doc in docs:
        last = max(0, (doc['stored_chunks'] or 1) - 1)
        for position, index in enumerate(dict.fromkeys([0, last, last // 2])):
            targets.append((position, str(UUID(doc['id'])), index))
    if not targets:
        return []
    filters = ','.join(f'and(document_id.eq.{doc},chunk_index.eq.{index})' for _, doc, index in targets)
    rows = ready_chunks(ws, project_id).or_(filters).execute().data
    lookup = {(r['document_id'], r['chunk_index']): r for r in rows}
    return [candidate(lookup[d, i]) for _, d, i in sorted(targets, key=lambda x: x[0]) if (d, i) in lookup]


def has_ready_documents(ws: Workspace, project_id):
    return bool(ws.db.table('pm_documents').select('id').eq('project_id', project_id)
                .eq('status', 'ready').limit(1).execute().data)


def prepare_turn(ws: Workspace, request: ChatRequest, metrics=None):
    metrics = {} if metrics is None else metrics

    def embed(text):
        start = perf_counter()
        vector = query_embedding(ws.owner, request.project_id, text, metrics)
        metrics['embedding_ms'] = elapsed(start)
        return vector

    ws.require_chat(request.chat_id, request.project_id)
    question = request.question
    project = request.project_id
    follow = bool(FOLLOW_UP.search(question) or OVERVIEW.search(question))
    # Only the embedding worker touches Gemini. Database calls stay on the request thread.
    with ThreadPoolExecutor(max_workers=1) as worker:
        if not follow:
            pending = worker.submit(embed, question)
        try:
            history = get_recent_chat_history(ws, request.chat_id)
        except Exception as exc:
            raise HTTPException(503, 'Chat history unavailable. Please retry.') from exc
        query = search_text(question, history)
        metrics['follow_up'] = query != question
        if follow:
            pending = worker.submit(embed, query)
        extra, overview = [], []
        try:
            extra = exact_candidates(ws, project, query)
            if OVERVIEW.search(question) and not (keywords(query) - GENERIC):
                overview = overview_chunks(ws, project)
        except Exception:
            logging.warning('Optional retrieval path unavailable; using semantic search.')
        vector = pending.result()
    if not vector:
        raise HTTPException(503, 'Question embedding unavailable. Please retry.')
    try:
        start = perf_counter()
        rows = ws.db.rpc('pm_match_documents', {
            'query_embedding': vector, 'match_count': 40, 'filter_project_id': project,
        }).execute().data
        metrics.update(search_ms=elapsed(start), vector=len(rows), lexical=len(extra), overview=len(overview),
                       candidates=len({r.get('id') for r in rows + extra + overview}))
        if not rows and not extra and not overview and not has_ready_documents(ws, project):
            return [], history, NO_DOCUMENTS
        ranked = select_evidence([*rows, *extra], settings.rag_min_similarity, query)
        # Reserve room for semantic matches even when several documents have opening pages.
        evidence = dedupe([*overview[:1], *ranked[:2], *overview[1:], *ranked[2:]])
        return evidence, history, None
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, 'Document search unavailable. Please retry.') from exc
