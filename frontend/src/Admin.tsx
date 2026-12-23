import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  LogOut,
  RefreshCw,
  Search,
  Timer,
  Layers,
  ChartNoAxesColumn,
  CircleHelp,
  ListChecks,
} from 'lucide-react';
import { workspaceClient } from './auth';
import './admin.css';

const admin = workspaceClient!;
const pageSize = 50;
type Hit = {
  id: string;
  rank: number;
  path: string;
  page: number;
  chars: number;
  cosine: number | null;
  cited: boolean;
};
type Run = {
  id: string;
  chat_id: string;
  turn_id: string;
  mode: string;
  created_at: string;
  outcome: string;
  grades: Record<string, boolean>;
  question?: string;
  metrics: {
    hits: Hit[];
    candidates?: number;
    vector?: number;
    lexical?: number;
    overview?: number;
    cache_hit?: boolean;
    follow_up?: boolean;
    embedding_ms?: number;
    search_ms?: number;
    retrieval_ms?: number;
    first_ms?: number;
    total_ms: number;
  };
};
type Passage = { id: string; content: string; pm_documents: { filename: string } };
const duration = (v?: number) =>
  v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`;
const percent = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—');
const key = (run: Run) => `${run.chat_id}:${run.turn_id}`;
const title = (run: Run) => run.question || `Query · ${run.id.slice(0, 8)}`;
const when = (run: Run) =>
  new Date(run.created_at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export default function Admin({ onLogout, logoutError }: { onLogout: () => void; logoutError: string }) {
  return (
    <main className="audit">
      <header>
        <div className="audit-width audit-row">
          <div className="audit-brand">
            <Activity size={21} />
            ProjectMind AI <small>Admin</small>
          </div>
          <button onClick={onLogout}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </header>
      {logoutError && <p role="alert">{logoutError}</p>}
      <Dashboard />
    </main>
  );
}

function Dashboard() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [selected, select] = useState('');
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [refresh, reload] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [outcome, setOutcome] = useState('');
  const [mode, setMode] = useState('');
  useEffect(() => {
    let live = true;
    async function load() {
      setBusy(true);
      setError('');
      let q = admin
        .from('pm_retrieval_runs')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id');
      if (mode) q = q.eq('mode', mode);
      if (outcome) q = q.eq('outcome', outcome);
      const { data, error } = await q.range(page * pageSize, (page + 1) * pageSize);
      if (error || !data) throw new Error();
      const rows = data.slice(0, pageSize) as Run[];
      // Query text only with the corresponding signed-in workspace's RLS permissions.
      if (rows.length) {
        const result = await admin
          .from('pm_messages')
          .select('chat_id,turn_id,content')
          .eq('role', 'user')
          .in(
            'turn_id',
            rows.map((r) => r.turn_id),
          );
        const messages = new Map((result.data ?? []).map((m) => [`${m.chat_id}:${m.turn_id}`, m.content]));
        for (const run of rows) run.question = messages.get(key(run));
      }
      if (live) {
        setMore(data.length > pageSize);
        setRuns(rows);
      }
    }
    load()
      .catch(() => {
        if (live) {
          setRuns([]);
          setError('Cannot read metrics. Check your admin session and retry.');
        }
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [page, refresh, mode, outcome]);
  const rows = runs.filter((r) => `${title(r)} ${r.id}`.toLowerCase().includes(search.trim().toLowerCase()));
  const current = rows.find((r) => r.id === selected) ?? rows[0];
  const times = rows
    .map((r) => r.metrics.retrieval_ms)
    .filter((t): t is number => t != null)
    .sort((a, b) => a - b);
  const reviewed = rows.filter(
    (r) => r.metrics.hits.length && r.metrics.hits.every((h) => typeof r.grades[h.id] === 'boolean'),
  );
  const mrr = reviewed.reduce((sum, r) => {
    const first = r.metrics.hits.find((h) => r.grades[h.id]);
    return sum + (first ? 1 / first.rank : 0);
  }, 0);
  const cards = [
    ['Queries', rows.length],
    ['Median retrieval', duration(times[Math.ceil(times.length * 0.5) - 1])],
    ['P95 retrieval', duration(times[Math.ceil(times.length * 0.95) - 1])],
    ['No evidence', percent(rows.filter((r) => r.outcome === 'no_evidence').length, rows.length)],
    [`MRR · ${reviewed.length} reviewed`, reviewed.length ? (mrr / reviewed.length).toFixed(2) : '—'],
  ];
  const icons = [Layers, Timer, ChartNoAxesColumn, CircleHelp, ListChecks];
  return (
    <div className="audit-width audit-content">
      <div className="audit-row audit-title">
        <div>
          <h1>Retrieval performance</h1>
          <p>Metrics for the filtered results on this page · Up to {pageSize} queries</p>
        </div>
        <button className="audit-refresh" disabled={busy} onClick={() => reload((n) => n + 1)}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      <div className="audit-stats">
        {cards.map(([label, value], index) => {
          const Icon = icons[index];
          return (
            <div key={label}>
              <small>
                <Icon size={16} />
                {label}
              </small>
              <strong>{busy ? '…' : value}</strong>
            </div>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="audit-grid">
        <section className="audit-history">
          <div className="audit-row">
            <h2>Query history</h2>
            <small>{rows.length} shown</small>
          </div>
          <div className="audit-filters">
            <label>
              <Search size={16} />
              <input
                type="search"
                aria-label="Search this page"
                placeholder="Search queries or ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Answer mode"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All modes</option>
              {['ask', 'summary', 'study'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Outcome"
              value={outcome}
              onChange={(e) => {
                setOutcome(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All outcomes</option>
              {['answered', 'uncited', 'no_evidence', 'failed', 'interrupted'].map((x) => (
                <option value={x} key={x}>
                  {x.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="audit-list">
            {busy ? (
              <p>Loading measurements…</p>
            ) : (
              rows.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={current.id === r.id}
                  onClick={() => {
                    select(r.id);
                    if (matchMedia('(max-width: 850px)').matches)
                      document.querySelector('.audit-detail')?.scrollIntoView();
                  }}
                >
                  <b>{title(r)}</b>
                  <span>
                    {when(r)} · {r.mode} · {duration(r.metrics.retrieval_ms)}
                  </span>
                  <span className="audit-row">
                    <small className="audit-badge" data-status={r.outcome}>
                      {r.outcome.replace('_', ' ')}
                    </small>
                    {r.metrics.hits.length} {r.metrics.hits.length === 1 ? 'passage' : 'passages'}
                  </span>
                </button>
              ))
            )}
            {!busy && !rows.length && (
              <p>No matching queries. Send a new question in chat, then refresh here.</p>
            )}
          </div>
          <div className="audit-row">
            <button aria-label="Previous page" disabled={busy || !page} onClick={() => setPage(page - 1)}>
              <ArrowLeft size={16} />
            </button>
            Page {page + 1}
            <button aria-label="Next page" disabled={busy || !more} onClick={() => setPage(page + 1)}>
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
        {current && !busy ? (
          <Detail
            key={current.id}
            run={current}
            update={(grades) =>
              setRuns((prev) => prev.map((r) => (r.id === current.id ? { ...r, grades } : r)))
            }
          />
        ) : (
          <section>
            <h2>Query inspector</h2>
            <p>Select a recorded query to inspect its retrieval path, timings and ranked passages.</p>
          </section>
        )}
      </div>
      <details>
        <summary>How to read these metrics</summary>
        <p>
          Retrieval includes workspace checks, context, embedding, search and ranking. Steps can overlap.
          First text and total are measured from the same server start, excluding network delivery. Cosine
          similarity is not answer accuracy. Precision is the fraction of selected passages marked relevant;
          MRR averages the reciprocal rank of the first relevant passage, or zero for none. Both use fully
          graded results only.
        </p>
      </details>
    </div>
  );
}

function Detail({ run, update }: { run: Run; update: (grades: Run['grades']) => void }) {
  const [chunks, setChunks] = useState<Passage[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const m = run.metrics;
  const hits = m.hits;
  useEffect(() => {
    let live = true;
    async function load() {
      if (!run.question || !hits.length) return;

      const { data, error } = await admin
        .from('pm_document_chunks')
        .select('id,content,pm_documents(filename)')
        .in(
          'id',
          hits.map((h) => h.id),
        );
      if (live && error) setError('Passages unavailable. Refresh to try again.');
      if (live) setChunks((data ?? []) as unknown as Passage[]);
    }
    void load();
    return () => {
      live = false;
    };
  }, [hits, run.question]);
  async function grade(id: string, value: boolean) {
    setSaving(true);
    setError('');
    const grades = { ...run.grades };
    if (grades[id] === value) delete grades[id];
    else grades[id] = value;
    const { error } = await admin
      .from('pm_retrieval_runs')
      .update({ grades })
      .eq('id', run.id)
      .select('id')
      .single();
    if (error) setError('Rating was not saved. Refresh and retry.');
    else update(grades);
    setSaving(false);
  }
  const judged = hits.filter((h) => typeof run.grades[h.id] === 'boolean').length;
  const timings: [string, number | undefined][] = [
    ['Embedding', m.embedding_ms],
    ['Vector search', m.search_ms],
    ['Retrieval', m.retrieval_ms],
    ['First text', m.first_ms],
    ['Total', m.total_ms],
  ];
  return (
    <section className="audit-detail">
      <small>
        {when(run)} · {run.mode} · {m.follow_up ? 'Follow-up' : 'Direct'} · {run.outcome.replace('_', ' ')}
      </small>
      <h2>{title(run)}</h2>
      {!run.question && <p>Private or unavailable turn. Only measurements are shown.</p>}
      <div className="audit-breakdown">
        <div className="audit-timings">
          <h3>Server timing</h3>
          {timings.map(([label, t]) => (
            <div key={label}>
              <span>{label}</span>
              <meter aria-label={label} min={0} max={Math.max(1, m.total_ms)} value={t ?? 0} />
              <b>{duration(t)}</b>
            </div>
          ))}
        </div>
        <div className="audit-counts">
          <h3>Evidence selection</h3>
          <dl>
            {[
              ['Unique candidates', m.candidates],
              ['Selected', hits.length],
              ['Cited', hits.filter((h) => h.cited).length],
              ['Characters', hits.reduce((n, h) => n + h.chars, 0)],
            ].map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="audit-sources">
        <span>
          Vector <b>{m.vector ?? '—'}</b>
        </span>
        <span>
          Exact lookup <b>{m.lexical ?? '—'}</b>
        </span>
        <span>
          Overview <b>{m.overview ?? '—'}</b>
        </span>
        <span>
          Embedding cache <b>{m.cache_hit == null ? '—' : m.cache_hit ? 'hit' : 'miss'}</b>
        </span>
      </div>
      <div className="audit-row">
        <h3>Ranked passages</h3>
        <small>
          {judged}/{hits.length} reviewed · Precision{' '}
          {judged === hits.length ? percent(hits.filter((h) => run.grades[h.id]).length, hits.length) : '—'}
        </small>
      </div>
      {error && <p role="alert">{error}</p>}
      {!hits.length && <p>No passages selected for this attempt.</p>}
      {hits.map((h) => {
        const chunk = chunks.find((x) => x.id === h.id);
        return (
          <article key={h.id}>
            <div className="audit-row">
              <b>
                #{h.rank} · {chunk?.pm_documents?.filename ?? h.path} · p. {h.page ?? '—'}
              </b>
              <small className="audit-badge" data-status={h.cited ? 'answered' : 'uncited'}>
                {h.cited ? 'Cited' : 'Not cited'}
              </small>
            </div>
            <p>
              {h.path} · Cosine {h.cosine == null ? '—' : h.cosine.toFixed(3)} · {h.chars} characters
            </p>
            {chunk && (
              <>
                <blockquote>{chunk.content}</blockquote>
                <div className="audit-tools">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      disabled={saving}
                      aria-pressed={run.grades[h.id] === v}
                      onClick={() => grade(h.id, v)}
                    >
                      {v ? 'Relevant' : 'Not relevant'}
                    </button>
                  ))}
                </div>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
