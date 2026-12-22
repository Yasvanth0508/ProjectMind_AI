import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, FileText, X, Sparkles, Plus, Mic, Info } from 'lucide-react';
import { DocFile } from '../types';

interface ChatInputProps {
  onSendMessage: (text: string, files: DocFile[]) => void;
  projectFiles: DocFile[];
  disabled?: boolean;
}

export function ChatInput({ onSendMessage, projectFiles, disabled = false }: ChatInputProps) {
  const [text, setText] = useState('');
  const [draftAttachments, setDraftAttachments] = useState<DocFile[]>([]);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea height as text content wraps
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [text]);

  const handleSend = () => {
    if (disabled) return;
    if (!text.trim() && draftAttachments.length === 0) return;
    onSendMessage(text.trim(), draftAttachments);
    setText('');
    setDraftAttachments([]);
    setShowAttachMenu(false);
    
    // Reset textarea focus
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 20);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleAttachment = (file: DocFile) => {
    setDraftAttachments(prev => {
      const exists = prev.find(f => f.id === file.id);
      if (exists) {
        return prev.filter(f => f.id !== file.id);
      } else {
        return [...prev, file];
      }
    });
    setShowAttachMenu(false);
  };

  const removeDraftAttachment = (id: string) => {
    setDraftAttachments(prev => prev.filter(f => f.id !== id));
  };

  return (
    <div className="bg-sleek-bg p-4 sm:p-5 relative select-none">
      <div className="md:w-[60%] mx-auto w-[92%] relative flex flex-col gap-2.5">
        
        {/* Attachment Dropdown Menus */}
        {showAttachMenu && (
          <div className="absolute bottom-full mb-3 left-0 w-72 bg-sleek-modal border border-sleek-border rounded-xl p-3.5 shadow-2xl z-40 animate-scale-up">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-sleek-border">
              <span className="text-[10px] font-semibold text-sleek-text-secondary tracking-wider uppercase">Reference Project Files</span>
              <button 
                onClick={() => setShowAttachMenu(false)}
                className="text-sleek-text-secondary hover:text-sleek-text-primary"
              >
                <X className="size-3" />
              </button>
            </div>

            {projectFiles.length > 0 ? (
              <div className="space-y-1 max-h-[160px] overflow-y-auto scrollbar-thin">
                {projectFiles.map(file => {
                  const isAttached = !!draftAttachments.find(d => d.id === file.id);
                  return (
                    <button
                      key={file.id}
                      onClick={() => toggleAttachment(file)}
                      className={`flex items-center justify-between w-full p-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                        isAttached 
                          ? 'bg-sleek-accent-muted text-sleek-accent border border-sleek-accent/15' 
                          : 'hover:bg-sleek-bg text-sleek-text-secondary hover:text-sleek-text-primary border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="size-3.5 text-sleek-accent flex-shrink-0" />
                        <span className="truncate max-w-[150px]">{file.name}</span>
                      </div>
                      <span className="text-[9px] text-sleek-text-secondary font-mono">{file.size}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-sleek-text-secondary text-center py-4">No documents available. Upload some in the top bar or workspace files menu!</p>
            )}
          </div>
        )}

        {/* Display Active Draft Attachment Chips */}
        {draftAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-1 animate-fade-in">
            {draftAttachments.map(doc => (
              <div 
                key={doc.id}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-sleek-accent-muted border border-sleek-accent/15 rounded-full text-xs text-sleek-accent font-sans"
              >
                <FileText className="size-3 text-sleek-accent" />
                <span className="truncate max-w-[120px] font-medium text-[11px]">{doc.name}</span>
                <span className="text-[9px] text-sleek-text-secondary font-mono">({doc.size})</span>
                <button
                  type="button"
                  onClick={() => removeDraftAttachment(doc.id)}
                  className="p-0.5 rounded-full hover:bg-sleek-accent/10 hover:text-sleek-accent text-sleek-accent cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Core Input Field Pill Container */}
        <div className={`bg-[#2f2f2f] rounded-[32px] px-4 py-2.5 flex items-center justify-between gap-1.5 shadow-xl transition-all focus-within:ring-1 focus-within:ring-white/10 ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}>
          
          {/* Attachment Button (Plus icon at bottom-left inside pill) */}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowAttachMenu(!showAttachMenu)}
            className="flex items-center justify-center size-9.5 rounded-full bg-[#3d3d3d] hover:bg-[#4f4f4f] text-neutral-200 hover:text-white transition-all cursor-pointer flex-shrink-0 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Attach project docs"
          >
            <Plus className="size-5.5" />
          </button>

          {/* Textarea */}
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={disabled ? "Aura is typing a response..." : "Message Aura Workspace..."}
            rows={1}
            className="flex-1 bg-transparent py-2.5 px-2 text-[15px] text-[#ececec] placeholder-[#9e9e9e] focus:outline-none resize-none leading-relaxed overflow-y-auto max-h-[160px] cursor-text min-h-[40px] disabled:cursor-not-allowed"
          />

          {/* Messaging Tools and Send Buttons inside the pill at bottom-right */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Benchmark Preset button */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => setText(prev => prev + "⚡ Execute benchmark analysis ")}
              className="p-1.5 hover:bg-white/10 rounded-full text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer hidden sm:block disabled:opacity-50 disabled:cursor-not-allowed"
              title="Benchmark Helper Preset"
            >
              <Sparkles className="size-4.5" />
            </button>
            
            {/* Dictation button */}
            <button
              type="button"
              disabled={disabled}
              className="p-1.5 hover:bg-white/10 rounded-full text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Voice dictation input"
              onClick={() => {
                const speechPresets = [
                  "Benchmark custom project components performance instantly",
                  "What triggers layout shifts inside Next.js page transitions?",
                  "Can you write callback handlers for OAuth token programmatics?"
                ];
                const selected = speechPresets[Math.floor(Math.random() * speechPresets.length)];
                setText(selected);
              }}
            >
              <Mic className="size-4.5" />
            </button>

            {/* SEND / SUBMIT BUTTON: Solid white circle with a dark arrow pointing up */}
            <button
              type="button"
              onClick={handleSend}
              disabled={disabled || (!text.trim() && draftAttachments.length === 0)}
              className={`size-9 rounded-full transition-all duration-150 flex items-center justify-center cursor-pointer ${
                (!disabled && (text.trim() || draftAttachments.length > 0))
                  ? 'bg-white hover:bg-neutral-200 text-black shadow-md'
                  : 'bg-[#3d3d3d] text-[#6d6d6d] cursor-not-allowed'
              }`}
            >
              <ArrowUp className="size-5" />
            </button>
          </div>

        </div>

        {/* Dynamic status helper layout */}
        <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-neutral-500/80 self-center">
          <span>Aura AI Workspace can make mistakes. Check important manuals.</span>
        </div>
      </div>
    </div>
  );
}
