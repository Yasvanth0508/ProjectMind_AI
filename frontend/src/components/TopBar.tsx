import { useContext } from 'react';
import { LibraryContext } from './WorkspaceVisuals';
import { useEffect, useRef, useState } from 'react';
import { Plus, UploadCloud, Folder, FileText, X, Menu } from 'lucide-react';
import { Project, Chat } from '../types';

import { deletePDF, LibraryItem, listDocuments, originalPDF, retryPDF } from '../api/uploadApi';
import { errorMessage } from '../api/client';

interface TopBarProps {
  activeProject: Project | null;
  activeChat: Chat | null;
  onUploadPDFClick: () => void;
  onNewChatClick: () => void;
  onToggleSidebarMobile: () => void;
}

export function TopBar({
  activeProject,
  activeChat,
  onUploadPDFClick,
  onNewChatClick,
  onToggleSidebarMobile
}: TopBarProps) {
  const [showDocsPopover, setShowDocsPopover] = useState(false);

  const {rows} = useContext(LibraryContext);
  const count = rows?.filter(row => row.status === 'ready').length;
  return <header id="topbar">
    <button className="xl:hidden text-white" title="Toggle Sidebar Menu" onClick={onToggleSidebarMobile}><Menu size={18} /></button>
    <div className="crumb">
      <Folder size={18} /><span className="truncate">{activeProject?.name ?? 'ProjectMind'}</span>
      {activeChat && <span className="muted hidden truncate sm:block">/　{activeChat.title}</span>}
    </div>
    {activeProject && <>
      <button id="pm-documents" aria-label="Documents" className="glass" onClick={() => setShowDocsPopover(!showDocsPopover)}>
        {count ? <i className="gdot" /> : <FileText size={16} />}
        <span className="hidden sm:inline">{count === undefined ? 'Documents' : `${count} source${count===1?'':'s'} ready`}</span>
      </button>
      {showDocsPopover && <Library key={activeProject.id} projectId={activeProject.id} close={() => setShowDocsPopover(false)} />}
      <button className="glass" onClick={onUploadPDFClick} aria-label="Add source" id="upload-pdf-topbar-btn">
        <UploadCloud size={16} /><span className="hidden sm:inline">Add source</span>
      </button>
      <button className="glass xl:hidden" onClick={onNewChatClick} aria-label="New chat" id="new-chat-topbar-btn"><Plus size={16} /></button>
    </>}
  </header>;
}

function Library({ projectId, close }: { projectId: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {publish} = useContext(LibraryContext);
  const [items, setItems] = useState<LibraryItem[]>();
  useEffect(() => {
    if (items) publish(projectId, items);
  }, [items, projectId, publish]);
  const [busy, setBusy] = useState('Loading documents…');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const [deleting, setDeleting] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
    void run('Loading documents…', refresh);
  }, [projectId]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (busy || !items?.some(item => item.status === 'pending')) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const latest = await listDocuments(projectId);
        if (current) setItems(latest);
      } catch (err) {
        if (current) setError(errorMessage(err));
      }
    }, 2500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [busy, items, projectId]);

  async function refresh() {
    setItems(await listDocuments(projectId));
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  function open(item: LibraryItem, download: boolean) {
    return run('Fetching PDF…', async () => {
      const url = await originalPDF(item.id);
      if (!download && dialog.current) {
        setPreview(url);
        return;
      }
      if (download) {
        const link = document.createElement('a');
        link.href = url;
        link.download = item.filename;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  return (
    <dialog ref={dialog} onCancel={close} aria-label="Project documents"
      className="m-auto w-[min(90vw,760px)] rounded-2xl border border-pm-border bg-pm-modal text-pm-text-primary p-5 backdrop:bg-black/70">
      <header className="flex items-center gap-4 mb-4">
        <h2 className="font-semibold flex-1">Project documents</h2>
        <button className="text-xs" disabled={!!busy} onClick={() => preview ? setPreview('') : run('Refreshing…', refresh)}>
          {preview ? 'Back to documents' : 'Refresh'}
        </button>
        <button aria-label="Close documents" onClick={close}><X className="size-4" /></button>
      </header>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {preview ? <iframe title="PDF preview" src={preview} className="w-full h-[70vh]" /> : (
        <fieldset disabled={!!busy} className="max-h-[65vh] overflow-y-auto space-y-3">
          {items?.length === 0 && <p>No documents yet. Choose Add source to import a PDF, image or link.</p>}
          {items?.map(item => (
            <article key={item.id} className="p-4 rounded-xl bg-pm-input space-y-2 text-sm">
              <h3 className="break-all font-medium">{item.filename}</h3>
              <p className="text-xs text-pm-muted">{item.byte_size ? `${Math.ceil(item.byte_size / 1024)} KB` : 'Index only'} · {new Date(item.created_at).toLocaleDateString()} · {item.status}</p>
              {item.status !== 'ready' && <div className="space-y-1 text-xs">
                {item.total_chunks > 0 ? <>
                  <p>{item.stored_chunks} of {item.total_chunks} chunks saved</p>
                  <progress aria-label="Saved chunks" className="w-full accent-indigo-400" value={item.stored_chunks} max={item.total_chunks} />
                </> : item.status === 'pending' && <p>Waiting for text extraction…</p>}
                {item.index_error && <p className="text-rose-700">{item.index_error}</p>}
                {item.status === 'pending' && item.lease_until && Date.parse(item.lease_until) <= Date.now() && <p>Indexing stalled. Retry to resume.</p>}
              </div>}
              <div className="flex flex-wrap gap-4 text-xs text-blue-700">
                {deleting === item.id ? <>
                  <span className="text-rose-700">Permanently remove this source and its index?</span>
                  <button onClick={() => setDeleting('')}>Cancel</button>
                  <button onClick={() => run('Deleting…', async () => {
                    await deletePDF(item.id);
                    setItems(previous => previous?.filter(doc => doc.id !== item.id));
                    setDeleting('');
                  })}>Confirm deletion</button>
                </> : <>
                  {!!item.byte_size && <>
                    <button onClick={() => open(item, false)}>Preview</button>
                    <button onClick={() => open(item, true)}>Download</button>
                    {item.status !== 'ready' && (!item.lease_until || Date.parse(item.lease_until) <= Date.now()) && <button onClick={() => run('Indexing…', async () => {
                      await retryPDF(item.id);
                      await refresh();
                    })}>Retry indexing</button>}
                  </>}
                  <button className="text-rose-700" onClick={() => setDeleting(item.id)}>Delete</button>
                </>}
              </div>
            </article>
          ))}
        </fieldset>
      )}
    </dialog>
  );
}
