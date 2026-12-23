import { useEffect, useRef, useState } from 'react';
import { FileUp, Link2, X } from 'lucide-react';
import { sourceAccept, sourceError } from '../api/uploadApi';
import { errorMessage } from '../api/client';

export function AddSource({ initial, project, close, submit }: {
  initial: File | string; project: string; close: () => void;
  submit: (source: File | string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(typeof initial === 'string' ? null : initial);
  const [url, setUrl] = useState(typeof initial === 'string' ? initial : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  function choose(next?: File) {
    if (!next || busy) return;
    setError(sourceError(next));
    setUrl('');
    setFile(next);
  }
  return <dialog ref={dialog} aria-label="Add source" className="pm-evidence pm-import"
    onCancel={event => busy ? event.preventDefault() : close()}
    onPaste={event => {
      const image = event.clipboardData.files[0];
      if (image) { event.preventDefault(); choose(image); }
    }}>
    <header><h2 className="font-bold">Add source</h2>
      <button className="pm-icon-btn" aria-label="Close import" disabled={busy} onClick={close}><X size={18} /></button>
    </header>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy || (!file && !url.trim())) return;
      if (file && sourceError(file)) return setError(sourceError(file));
      if (!file && !/^https:\/\//i.test(url.trim())) return setError('Use a public link starting with https://');
      setBusy(true);
      setError('');
      try { await submit(file ?? url.trim()); close(); }
      catch (err) { setError(errorMessage(err)); setBusy(false); }
    }}>
      <fieldset disabled={busy}>
        <p className="my-4 text-sm text-slate-600 truncate">Add to <strong>{project}</strong></p>
        <input ref={input} type="file" hidden accept={sourceAccept} onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className="pm-import-file" onClick={() => input.current?.click()}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
          <FileUp size={24} /><strong>{file?.name || 'Choose a file, drop it here or paste an image'}</strong>
          <small>PDF up to 10 MB · PNG, JPEG or WebP up to 4 MB</small>
        </button>
        <label className="mt-5 mb-2 flex items-center gap-2 font-semibold text-sm" htmlFor="source-link"><Link2 size={16} /> Or paste a public webpage</label>
        <input id="source-link" type="url" value={url} placeholder="https://example.org/article" autoComplete="off"
          className="w-full rounded-xl border border-slate-200 p-3 text-base" maxLength={2048}
          onChange={e => { setUrl(e.target.value); setFile(null); setError(''); }} />
        <p className="mt-3 text-xs leading-relaxed text-slate-600">Images go to Gemini for transcription. Web imports save one page of text, not a live site. Only add public links without access tokens. Both are stored as PDF snapshots.</p>
        {error && <p role="alert" className="pm-auth-error mt-3">{error}</p>}
        <footer><button type="button" className="pm-btn pm-btn-ghost" onClick={close}>Cancel</button>
          <button className="pm-btn pm-btn-primary" disabled={!file && !url.trim()}>{busy ? 'Importing…' : 'Import source'}</button>
        </footer>
      </fieldset>
    </form>
  </dialog>;
}
