import React, { useState } from 'react';
import { 
  Plus, 
  UploadCloud, 
  Folder, 
  MessageSquare, 
  FileText, 
  CornerDownRight, 
  Eye, 
  Sparkles, 
  ChevronsUpDown,
  BookOpen,
  Calendar,
  X,
  PlusCircle,
  Menu
} from 'lucide-react';
import { Project, Chat, DocFile } from '../types';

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

  return (
    <div className="h-16 border-b border-sleek-border bg-sleek-sidebar px-4 sm:px-6 flex items-center justify-between select-none flex-shrink-0 z-30">
      
      {/* Context info (Project & Chat details) */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Mobile menu trigger */}
        <button
          onClick={onToggleSidebarMobile}
          className="p-1 px-2 md:hidden text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border border border-sleek-border rounded cursor-pointer transition-colors"
          title="Toggle Sidebar Menu"
        >
          <Menu className="size-4" />
        </button>

        {activeProject ? (
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1 text-sleek-text-secondary text-xs truncate max-w-[120px] sm:max-w-none">
              <Folder className="size-3 text-sleek-text-secondary" />
              <span className="font-semibold text-sleek-text-secondary hover:text-sleek-text-primary transition-colors uppercase tracking-wider text-[10px]">
                {activeProject.name}
              </span>
            </div>
            
            <span className="text-sleek-border select-none text-xs">/</span>

            <div className="flex items-center gap-1.5 text-sleek-text-primary text-xs sm:text-sm font-medium min-w-0">
              <MessageSquare className="size-3.5 text-sleek-accent" />
              <span className="truncate">{activeChat ? activeChat.title : "Start new chat..."}</span>
            </div>

            {/* Document stats flag with interactive inventory viewer */}
            {activeProject.documents.length > 0 && (
              <div className="relative ml-1 sm:ml-2">
                <button
                  onClick={() => setShowDocsPopover(!showDocsPopover)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-sleek-accent-muted hover:bg-sleek-input border border-sleek-border text-[10px] text-sleek-text-primary font-mono transition-all cursor-pointer shadow-inner"
                >
                  <FileText className="size-3 text-sleek-accent" />
                  <span>{activeProject.documents.length} Docs</span>
                  <ChevronsUpDown className="size-2.5 text-sleek-text-secondary" />
                </button>

                {/* Popover */}
                {showDocsPopover && (
                  <div className="absolute left-0 mt-2 w-[280px] bg-sleek-modal border border-sleek-border rounded-xl p-3 shadow-2xl z-50 animate-scale-up">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-sleek-border text-xs text-sleek-text-secondary select-none">
                      <span className="font-semibold tracking-wider text-[10px] uppercase">Project Inventory ({activeProject.documents.length})</span>
                      <button 
                        onClick={() => setShowDocsPopover(false)}
                        className="text-sleek-text-secondary hover:text-sleek-text-primary text-xs"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                    
                    <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-0.5">
                      {activeProject.documents.map((doc) => (
                        <div key={doc.id} className="flex flex-col p-2 bg-sleek-bg border border-sleek-border rounded-lg text-xs hover:border-sleek-accent-hover transition-colors">
                          <div className="flex items-center gap-2">
                            <BookOpen className="size-3.5 text-sleek-accent flex-shrink-0" />
                            <span className="truncate font-medium text-sleek-text-primary">{doc.name}</span>
                          </div>
                          <div className="flex items-center justify-between mt-1 text-[10px] text-sleek-text-secondary font-mono">
                            <span>{doc.size}</span>
                            <span className="flex items-center gap-1"><Calendar className="size-2.5" /> {doc.uploadedAt}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-sleek-text-primary text-sm font-medium">
            <Sparkles className="size-4 text-sleek-accent animate-pulse" />
            <span>Select/Create a workspace project</span>
          </div>
        )}
      </div>

      {/* Primary TopBar Actions */}
      <div className="flex items-center gap-2">
        {activeProject && (
          <>
            <button
              onClick={onUploadPDFClick}
              id="upload-pdf-topbar-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 lg:px-4 lg:py-2 text-xs font-semibold text-sleek-text-primary bg-sleek-input border border-sleek-border hover:border-sleek-accent/40 hover:bg-sleek-border/70 rounded-lg transition-all duration-150 cursor-pointer shadow-sm active:scale-95"
            >
              <UploadCloud className="size-3.5 text-sleek-accent" />
              <span className="hidden sm:inline">Upload PDF</span>
              <span className="inline sm:hidden">PDF</span>
            </button>

            <button
              onClick={onNewChatClick}
              id="new-chat-topbar-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 lg:px-4 lg:py-2 text-xs font-bold text-black bg-sleek-accent hover:bg-sleek-accent-hover rounded-lg transition-all duration-150 cursor-pointer shadow-md shadow-black/20 active:scale-95"
            >
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">New Chat</span>
              <span className="inline sm:hidden">Chat</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
