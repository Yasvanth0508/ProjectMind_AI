"""Per-attempt retrieval measurements. Never store raw queries, passages or answers here."""
import logging
import os
from time import perf_counter

import httpx
from app.config import settings
from app.services.llm_service import NO_EVIDENCE


def elapsed(start):
    return round((perf_counter() - start) * 1000, 2)


class Run:
    def __init__(self, request):
        self.started = perf_counter()
        self.metrics = {'hits': []}
        self.record = {'chat_id': request.chat_id, 'turn_id': str(request.turn_id),
                       'mode': request.mode, 'outcome': 'failed', 'metrics': self.metrics}

    def retrieved(self, chunks):
        hits = []
        for i, row in enumerate(chunks, 1):
            path = 'overview' if row.get('similarity') is None else 'vector'
            hits.append({'id': row['id'], 'rank': i, 'path': row.get('path', path),
                         'page': row.get('metadata', {}).get('page'), 'chars': len(row['content']),
                         'cosine': row.get('similarity') if row.get('path') != 'lexical' else None,
                         'cited': False})
        self.metrics.update(hits=hits, retrieval_ms=elapsed(self.started))

    def complete(self, saved):
        cited = {s['chunk_id'] for s in saved.get('sources', [])}
        for hit in self.metrics['hits']:
            hit['cited'] = hit['id'] in cited
        if not self.metrics['hits'] or saved['content'].strip() == NO_EVIDENCE:
            self.record['outcome'] = 'no_evidence'
        else:
            self.record['outcome'] = 'answered' if cited else 'uncited'
        self.metrics['total_ms'] = elapsed(self.started)

    def persist(self, authorization):
        key = os.getenv('PM_METRICS_WRITER')
        if not key:
            return
        self.metrics.setdefault('total_ms', elapsed(self.started))
        try:
            response = httpx.post(settings.supabase_url.rstrip('/') + '/rest/v1/pm_retrieval_runs',
                                  headers={'apikey': settings.supabase_key, 'Authorization': authorization,
                                           'x-pm-writer': key, 'Prefer': 'return=minimal'},
                                  json=self.record, timeout=4)
            response.raise_for_status()
        except Exception:
            logging.warning('Could not record retrieval measurements.')
