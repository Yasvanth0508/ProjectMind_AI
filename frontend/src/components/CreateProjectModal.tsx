import React, { useState, useRef } from 'react';
import { X, UploadCloud, FileText, AlertCircle, Trash2 } from 'lucide-react';
import { DocFile } from '../types';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string, files: File[]) => void;
}

interface FileWithMeta {
  file: File;
  name: string;
  size: string;
  type: string;
}

export function CreateProjectModal({ isOpen, onClose, onCreate }: CreateProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<FileWithMeta[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    if (!incomingFiles) return;
    
    const fileArray: FileWithMeta[] = [];
    for (let i = 0; i < incomingFiles.length; i++) {
      const f = incomingFiles[i];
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

  const handleCreate = () => {
    if (!name.trim()) {
      setErrorMsg('Please specify a project name.');
      return;
    }
    const rawFiles = files.map(item => item.file);
    onCreate(name.trim(), description.trim(), rawFiles);
    // Reset and close
    setName('');
    setDescription('');
    setFiles([]);
    setErrorMsg('');
    onClose();
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in select-none">
      <div 
        id="create-project-modal-box"
        className="relative w-full max-w-lg bg-sleek-modal border border-sleek-border rounded-xl overflow-hidden shadow-2xl animate-scale-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-sleek-border bg-sleek-sidebar/40">
          <h2 className="text-base font-semibold text-sleek-text-primary flex items-center gap-2">
            <span>Create New Workspace Project</span>
          </h2>
          <button 
            onClick={onClose}
            className="p-1 rounded text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border transition-colors cursor-pointer"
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
            <label className="text-xs font-medium text-sleek-text-secondary">Project Name</label>
            <input 
              type="text"
              placeholder="e.g. Acme API Router"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-sleek-input border border-sleek-border rounded-lg text-sleek-text-primary placeholder-sleek-text-secondary/50 focus:outline-none focus:border-sleek-accent/65 focus:ring-1 focus:ring-sleek-accent/25 transition-all"
              autoFocus
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-sleek-text-secondary">Description (Optional)</label>
            <textarea 
              placeholder="Provide a quick brief explanation of files or scope..."
              value={description}
              rows={2}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-sleek-input border border-sleek-border rounded-lg text-sleek-text-primary placeholder-sleek-text-secondary/50 focus:outline-none focus:border-sleek-accent/65 focus:ring-1 focus:ring-sleek-accent/25 transition-all resize-none animate-slide-up"
            />
          </div>

          {/* Drag & Drop File Upload Area */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-sleek-text-secondary">Upload Referenced Documents (PDF, MD, text files)</label>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={triggerFileInput}
              className={`flex flex-col items-center justify-center p-6 border border-dashed rounded-lg transition-all duration-150 cursor-pointer text-center select-none ${
                isDragging 
                  ? 'border-sleek-accent bg-sleek-accent-muted' 
                  : 'border-sleek-border bg-sleek-bg hover:bg-sleek-input hover:border-sleek-accent/40'
              }`}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileSelect} 
                multiple 
                className="hidden"
                accept=".pdf,.json,.txt,.md,.css,.js"
              />
              <UploadCloud className={`size-8 mb-2 ${isDragging ? 'text-sleek-accent animate-bounce' : 'text-sleek-text-secondary'}`} />
              <p className="text-xs font-medium text-sleek-text-primary">
                Drag and drop your PDF docs here Or <span className="text-sleek-accent hover:underline font-semibold">browse files</span>
              </p>
              <p className="text-[10px] text-sleek-text-secondary mt-1">PDFs, JSONs, Markdown up to 10MB each</p>
            </div>
          </div>

          {/* Attached Files List */}
          {files.length > 0 && (
            <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
              <h4 className="text-[11px] font-semibold text-sleek-text-secondary tracking-wider uppercase select-none">To Be Uploaded ({files.length})</h4>
              <div className="space-y-1">
                {files.map((f, index) => (
                  <div key={index} className="flex items-center justify-between p-2 rounded-lg bg-sleek-bg border border-sleek-border text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="size-3.5 text-sleek-accent flex-shrink-0 animate-pulse" />
                      <span className="truncate text-sleek-text-primary max-w-[200px]">{f.name}</span>
                      <span className="text-[10px] text-sleek-text-secondary font-mono">({f.size})</span>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRemoveFile(index); }}
                      className="p-1 rounded text-sleek-text-secondary hover:text-rose-400 hover:bg-sleek-border transition-colors"
                      title="Remove file"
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
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-sleek-border bg-sleek-sidebar/40">
          <button 
            type="button"
            onClick={onClose}
            className="px-4 py-2 hover:bg-sleek-border text-sleek-text-secondary hover:text-sleek-text-primary rounded-lg text-xs font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button 
            type="button"
            onClick={handleCreate}
            className="px-4 py-2 bg-sleek-accent hover:bg-sleek-accent-hover active:scale-95 text-black rounded-lg text-xs font-bold transition-all shadow-md shadow-black cursor-pointer"
          >
            Create Project
          </button>
        </div>
      </div>
    </div>
  );
}
