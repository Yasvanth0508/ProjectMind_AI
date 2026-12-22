import React, { useState, useRef } from 'react';
import { X, UploadCloud, FileText, AlertCircle, Trash2 } from 'lucide-react';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string, files: File[]) => Promise<void>;
}

interface FileWithMeta {
  file: File;
  name: string;
  size: string;
  type: string;
}

export function CreateProjectModal({ isOpen, onClose, onCreate }: CreateProjectModalProps) {
  const [saving, setSaving] = useState(false);
  const [description, setDescription] = useState('');
  const [name, setName] = useState('');
  const [files, setFiles] = useState<FileWithMeta[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dialog = useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    if (isOpen) dialog.current?.showModal();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const addNewFiles = (incomingFiles: FileList | null) => {
    if (saving || !incomingFiles) return;

    const fileArray: FileWithMeta[] = [];
    for (let i = 0; i < incomingFiles.length; i++) {
      const f = incomingFiles[i];
      if (f.type !== 'application/pdf' || f.size > 10 * 1024 * 1024) {
        setErrorMsg('Select PDFs up to 10 MB each.');
        return;
      }
      const readableSize = (f.size / (1024 * 1024)).toFixed(1) + ' MB';

      fileArray.push({
        file: f,
        name: f.name,
        size: f.size > 1024 * 1024 ? readableSize : (f.size / 1024).toFixed(0) + ' KB',
        type: f.type || 'text/plain',
      });
    }

    setFiles(prev => [...prev, ...fileArray]);
    setErrorMsg('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    addNewFiles(e.dataTransfer.files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    addNewFiles(e.target.files);
  };

  const handleRemoveFile = (indexToRemove: number) => {
    setFiles(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      setErrorMsg('Please specify a project name.');
      return;
    }
    const rawFiles = files.map(item => item.file);
    setSaving(true);
    setErrorMsg('');
    try {
      await onCreate(name.trim(), description.trim(), rawFiles);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Project creation failed.');
      return;
    } finally {
      setSaving(false);
    }
    // Reset and close
    setDescription('');
    setName('');
    setFiles([]);
    setErrorMsg('');
    onClose();
  };

  const triggerFileInput = () => {
    if (!saving) fileInputRef.current?.click();
  };

  return (
    <dialog ref={dialog} aria-label="Create project" onCancel={event => {
      if (saving) event.preventDefault();
      else onClose();
    }} className="m-auto w-[min(92vw,512px)] bg-transparent text-pm-text-primary backdrop:bg-black/60 backdrop:backdrop-blur-sm">
      <div
        id="create-project-modal-box"
        className="relative w-full max-w-lg bg-pm-modal border border-pm-border rounded-xl max-h-[90dvh] overflow-y-auto shadow-2xl animate-scale-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-pm-border bg-pm-sidebar/40">
          <h2 className="text-base font-semibold text-pm-text-primary flex items-center gap-2">
            <span>Create New Workspace Project</span>
          </h2>
          <button
            aria-label="Close project form" disabled={saving} onClick={onClose}
            className="p-1 rounded text-pm-text-secondary hover:text-pm-text-primary hover:bg-pm-border transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs bg-red-950/40 border border-red-900/30 rounded-lg text-red-200 animate-fade-in">
              <AlertCircle className="size-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-pm-text-secondary">Project Name</label>
            <input
              aria-label="Project name" type="text" maxLength={120}
              placeholder="e.g. Acme API Router"
              disabled={saving} value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-pm-input border border-pm-border rounded-lg text-pm-text-primary placeholder-pm-text-secondary/50 focus:outline-none focus:border-pm-accent/65 focus:ring-1 focus:ring-pm-accent/25 transition-all"
              autoFocus
            />
          </div>

          <label className="block text-xs">Description (optional)
            <textarea rows={2} disabled={saving} value={description} maxLength={2000}
              onChange={e => setDescription(e.target.value)}
              className="mt-1 block w-full rounded-lg bg-pm-input p-3 text-sm text-pm-text-primary" />
          </label>

          {/* Drag & Drop File Upload Area */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-pm-text-secondary">Upload Referenced Documents (PDF)</label>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="button" tabIndex={0}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  triggerFileInput();
                }
              }}
              onClick={triggerFileInput}
              className={`flex flex-col items-center justify-center p-6 border border-dashed rounded-lg transition-all duration-150 cursor-pointer text-center select-none ${
                isDragging
                  ? 'border-pm-accent bg-pm-accent-muted'
                  : 'border-pm-border bg-pm-bg hover:bg-pm-input hover:border-pm-accent/40'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                className="hidden"
                accept=".pdf"
              />
              <UploadCloud className={`size-8 mb-2 ${isDragging ? 'text-pm-accent animate-bounce' : 'text-pm-text-secondary'}`} />
              <p className="text-xs font-medium text-pm-text-primary">
                Drag and drop your PDF docs here Or <span className="text-pm-accent hover:underline font-semibold">browse files</span>
              </p>
              <p className="text-[10px] text-pm-text-secondary mt-1">PDFs up to 10MB each</p>
            </div>
          </div>

          {/* Attached Files List */}
          {files.length > 0 && (
            <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
              <h4 className="text-[11px] font-semibold text-pm-text-secondary tracking-wider uppercase select-none">To Be Uploaded ({files.length})</h4>
              <div className="space-y-1">
                {files.map((f, index) => (
                  <div key={index} className="flex items-center justify-between p-2 rounded-lg bg-pm-bg border border-pm-border text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="size-3.5 text-pm-accent flex-shrink-0 animate-pulse" />
                      <span className="truncate text-pm-text-primary max-w-[200px]">{f.name}</span>
                      <span className="text-[10px] text-pm-text-secondary font-mono">({f.size})</span>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRemoveFile(index); }}
                      className="p-1 rounded text-pm-text-secondary hover:text-rose-400 hover:bg-pm-border transition-colors"
                      disabled={saving} title="Remove file"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-pm-border bg-pm-sidebar/40">
          <button
            type="button"
            disabled={saving} onClick={onClose}
            className="px-4 py-2 hover:bg-pm-border text-pm-text-secondary hover:text-pm-text-primary rounded-lg text-xs font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving} onClick={handleCreate}
            className="px-4 py-2 bg-pm-accent hover:bg-pm-accent-hover active:scale-95 text-black rounded-lg text-xs font-bold transition-all shadow-md shadow-black cursor-pointer"
          >
            {saving ? "Creating workspace…" : "Create Project"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
