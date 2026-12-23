import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { out, LoadingScreen, Mascot } from './components/Mascot';
import { LibraryContext, DashboardHome, HeroBackground, ModeRail, ThinkingIndicator, WritingBadge, CitationChip, SuccessSheet, useAppearance } from './components/WorkspaceVisuals';
import type { LibraryItem } from './api/uploadApi';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, FileText, BookOpen, Folder, MessageSquare, PlusCircle, Trash2, X } from 'lucide-react';
import { Project, Chat, Message, Source } from './types';
import { errorMessage, jsonRequest } from './api/client';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AnswerSources } from './components/MarkdownRenderer';
import { ChatMessage } from './components/ChatMessage';
import { ChatInput } from './components/ChatInput';
import { CreateProjectModal } from './components/CreateProjectModal';
import { fetchProjects, createProject, editProject, removeItem } from './api/projectApi';
import { fetchChats, createChat, fetchMessages, updateChatTitle } from './api/chatApi';
import { uploadProjectFile, originalPDF } from './api/uploadApi';
import { submitStreamChat } from './services/streamService';


import type { User } from '@supabase/supabase-js';

export default function App({ user, onLogout, onReady }: { user: User; onLogout: () => void; onReady?: () => void }) {
  const [editing, setEditing] = useState<{ project: Project; chat?: Chat } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editError, setEditError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const preference = `projectmind.selection.${user.id}`;
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSidebarMobileOpen, setIsSidebarMobileOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const retry = useRef<{ chatId: string; question: string; turnId: string } | null>(null);
  const [evidence, setEvidence] = useState<Source | null>(null);
  const [pdfState, setPdfState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [citation, setCitation] = useState('');
  const viewer = useRef<HTMLDialogElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (evidence) viewer.current?.showModal();
  }, [evidence]);
  useEffect(() => {
    return () => {
      if (citation) URL.revokeObjectURL(citation.split('#')[0]);
    };
  }, [citation]);

  const [streamChat, setStreamChat] = useState<string | null>(null);
  const isTyping = !!streamChat;
  const follow = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!isSidebarMobileOpen) return;
    drawer.current?.showModal();
    const desktop = window.matchMedia('(min-width: 1280px)');
    const closeDrawer = () => setIsSidebarMobileOpen(false);
    desktop.addEventListener('change', closeDrawer);
    return () => desktop.removeEventListener('change', closeDrawer);
  }, [isSidebarMobileOpen]);
  const [busy, setBusy] = useState('');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const topBarFileInputRef = useRef<HTMLInputElement>(null);
  const activeProject = projects.find(p => p.id === activeProjectId);
  const activeChat = activeProject?.chats.find(c => c.id === activeChatId);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        // Identity check and project list are independent, so fetch them together.
        const [identity, rows] = await Promise.all([jsonRequest('/me'), fetchProjects()]);
        if (!current) return;
        if (identity.id !== user.id) throw new Error('Session mismatch. Sign in again.');
        if (!current) return;
        const list = await Promise.all(rows.map(async p => ({ ...p, chats: p.includesChats ? p.chats : await fetchChats(p.id) })));
        const [projectId, chatId] = (sessionStorage.getItem(preference) || '').split(':');
        const selected = list.find(p => p.id === projectId) ?? list[0];
        const first = selected?.chats.find(c => c.id === chatId) ?? selected?.chats[0];
        if (first) first.messages = await fetchMessages(first.id);
        if (!current) return;
        setProjects(list);
        setActiveProjectId(selected?.id ?? null);
        setActiveChatId(first?.id ?? null);
        setReady(true);
      } catch (error) {
        if (current) setLoadError(errorMessage(error));
      }
    }
    load();
    return () => { current = false; };
  }, [attempt, user.id, preference]);

  useEffect(() => {
    if (ready || loadError) onReady?.();
  }, [ready, loadError, onReady]);

  useEffect(() => {
    if (ready) sessionStorage.setItem(preference, `${activeProjectId ?? ''}:${activeChatId ?? ''}`);
  }, [ready, preference, activeProjectId, activeChatId]);

  useEffect(() => {
    if (editing) dialog.current?.showModal();
  }, [editing]);

  useEffect(() => {
    follow.current = true;
    setShowLatest(false);
  }, [activeChatId]);

  useEffect(() => {
    if (follow.current) messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [activeChat?.messages]);

  useEffect(() => {
    if (toast?.type !== 'success') return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  function updateProject(id: string, edit: (project: Project) => Project) {
    setProjects(previous => previous.map(p => p.id === id ? edit(p) : p));
  }

  function updateChat(projectId: string, chatId: string, edit: (chat: Chat) => Chat) {
    updateProject(projectId, p => ({ ...p, chats: p.chats.map(c => c.id === chatId ? edit(c) : c) }));
  }

  async function handleSelectChat(projectId: string, chatId?: string) {
    if (busy) return;
    setIsSidebarMobileOpen(false);
    setBusy('Opening workspace…');
    setToast(null);
    try {
      if (chatId && chatId !== streamChat) {
        const messages = await fetchMessages(chatId);
        updateChat(projectId, chatId, chat => ({ ...chat, messages }));
      }
      setActiveProjectId(projectId);
      setActiveChatId(chatId ?? null);
    } catch (error) {
      setToast({ type: 'error', message: errorMessage(error) });
    } finally {
      setBusy('');
    }
  }

  function handleOpenCreateProject() {
    if (!busy) setIsCreateProjectOpen(true);
  }

  function manage(project: Project, chat?: Chat) {
    if (busy || isTyping) {
      setToast({ type: 'error', message: 'Finish the current operation before editing.' });
      return;
    }
    setIsSidebarMobileOpen(false);
    setEditError('');
    setConfirmDelete(false);
    setEditing({ project, chat });
  }

  async function saveChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const { project, chat } = editing;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    if (!confirmDelete && !name) return setEditError('Enter a name.');
    setEditError('');
    setBusy(confirmDelete ? 'Deleting…' : 'Saving…');
    try {
      if (confirmDelete) {
        await removeItem(chat ? 'chats' : 'projects', chat?.id ?? project.id);
        // Update local state instead of reloading the whole workspace.
        let nextProject: Project | undefined;
        let nextChat: Chat | undefined;
        if (chat) {
          const remaining = project.chats.filter(c => c.id !== chat.id);
          updateProject(project.id, p => ({ ...p, chats: p.chats.filter(c => c.id !== chat.id) }));
          if (activeChatId === chat.id) {
            nextProject = project;
            nextChat = remaining[0];
            setActiveChatId(nextChat?.id ?? null);
          }
        } else {
          const remaining = projects.filter(p => p.id !== project.id);
          setProjects(remaining);
          if (activeProjectId === project.id) {
            nextProject = remaining[0];
            nextChat = nextProject?.chats[0];
            setActiveProjectId(nextProject?.id ?? null);
            setActiveChatId(nextChat?.id ?? null);
          }
        }
        if (nextProject && nextChat && !nextChat.messages.length) {
          const [projectId, chatId] = [nextProject.id, nextChat.id];
          fetchMessages(chatId)
            .then(messages => updateChat(projectId, chatId, c => ({ ...c, messages })))
            .catch(error => setToast({ type: 'error', message: errorMessage(error) }));
        }
      } else if (chat) {
        const saved = await updateChatTitle(chat.id, name);
        updateChat(project.id, chat.id, c => ({ ...c, title: saved.title }));
      } else {
        const saved = await editProject(project.id, name, String(data.get('description') ?? '').trim());
        updateProject(project.id, p => ({ ...p, name: saved.name, description: saved.description }));
      }
      setEditing(null);
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  async function handleCreateProject(name: string, description: string, files: File[]) {
    setToast(null);
    const project = await createProject(name, description);
    const failures: string[] = [];
    for (const file of files) {
      try {
        project.documents.push(await uploadProjectFile(project.id, file));
      } catch (error) {
        failures.push(`${file.name}: ${errorMessage(error)}`);
      }
    }
    try {
      project.chats.push(await createChat(project.id, 'Welcome Workspace Chat'));
    } catch (error) {
      failures.push(`Use New Chat to retry. ${errorMessage(error)}`);
    }
    setProjects(previous => [project, ...previous]);
    setActiveProjectId(project.id);
    setActiveChatId(project.chats[0]?.id ?? null);
    setToast(failures.length
      ? { type: 'error', message: `Project created. ${failures.join(' ')}` }
      : { type: 'success', message: files.length ? 'Project created. Check Documents for indexing progress.' : 'Project created.' });
  }

  async function handleAddNewChat(projectId = activeProjectId) {
    const project = projects.find(p => p.id === projectId);
    if (!project || busy) return;
    setBusy('Creating chat…');
    setToast(null);
    try {
      const chat = await createChat(project.id, `Chat History ${project.chats.length + 1}`);
      updateProject(project.id, p => ({ ...p, chats: [chat, ...p.chats] }));
      setActiveChatId(chat.id);
      setActiveProjectId(project.id);
    } catch (error) {
      setToast({ type: 'error', message: errorMessage(error) });
    } finally {
      setBusy('');
    }
  }

  function handleUploadPDFFromUI() {
    if (!busy) topBarFileInputRef.current?.click();
  }

  async function handleTopBarFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !activeProjectId || busy) return;
    setToast(null);
    setBusy(`Uploading ${file.name}…`);
    try {
      const document = await uploadProjectFile(activeProjectId, file);
      updateProject(activeProjectId, p => ({ ...p, documents: [document, ...p.documents] }));
      setToast({ type: 'success', message: `Uploaded ${file.name}. Check Documents for indexing progress.` });
    } catch (error) {
      setToast({ type: 'error', message: errorMessage(error) });
    } finally {
      setBusy('');
    }
  }

  async function handleSendMessage(question: string, retryId?: string) {
    if (!activeProjectId || !activeChat || busy || isTyping) return false;
    const chatId = activeChat.id;
    const timestamp = new Date().toISOString();
    const prompt: Message = { id: crypto.randomUUID(), role: 'user', content: question, timestamp };
    const reply: Message = { id: crypto.randomUUID(), role: 'assistant', content: '', timestamp };
    const last = retry.current;
    const turnId = retryId ?? (last?.chatId === chatId && last.question === question ? last.turnId : crypto.randomUUID());
    const controller = new AbortController();
    abort.current = controller;
    const pending = [...activeChat.messages.filter(m => m.turnId !== turnId), { ...prompt, turnId }];
    follow.current = true;
    setStreamChat(chatId);
    setToast(null);
    updateChat(activeProjectId, chatId, c => ({ ...c, messages: pending }));
    try {
      const saved = await submitStreamChat(question, activeProjectId, chatId, turnId, appearance.mode, controller.signal, content => {
        updateChat(activeProjectId, chatId, c => ({ ...c, messages: [...pending, { ...reply, content }] }));
      });
      retry.current = null;
      setReaction('happy');
      updateChat(activeProjectId, chatId, c => ({ ...c, messages: [...pending, { ...reply, turnId, ...saved }] }));
    } catch (error) {
      retry.current = { chatId, question, turnId };
      updateChat(activeProjectId, chatId, () => activeChat);
      setToast({ type: 'error', message: controller.signal.aborted ? 'Stopped. Send again to retry.' : errorMessage(error) });
      return false;
    } finally {
      setStreamChat(null);
    }
    if (!activeChat.messages.length && /^(Welcome Workspace Chat|Chat History )/.test(activeChat.title)) {
      updateChatTitle(chatId, question.slice(0, 40)).then(saved => {
        updateChat(activeProjectId, chatId, c => ({ ...c, title: saved.title }));
      }).catch(() => setToast({ type: 'error', message: 'Could not update the chat title.' }));
    }
    return true;
  }

  const appearance = useAppearance();
  // Short-lived character reaction to what just happened (answer finished, upload done, error).
  const [reaction, setReaction] = useState<'happy' | 'sad' | null>(null);
  useEffect(() => {
    if (!reaction) return;
    const timer = setTimeout(() => setReaction(null), 2600);
    return () => clearTimeout(timer);
  }, [reaction]);
  useEffect(() => {
    if (toast) setReaction(toast.type === 'error' ? 'sad' : 'happy');
  }, [toast]);
  const [snapshot, setSnapshot] = useState<{ id: string; rows: LibraryItem[] }>();
  const rows = snapshot?.id === activeProjectId ? snapshot?.rows : undefined;
  const publish = React.useCallback((id: string, items: LibraryItem[]) => setSnapshot({id, rows: items}), []);
  const chatting = !!activeChat?.messages.length;
  const thinking = streamChat === activeChatId && isTyping && activeChat?.messages.at(-1)?.role === 'user';
  const firstName = String(user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '').trim().split(/\s+/)[0];
  const latest = activeProject?.documents[0];
  const uploaded = latest && toast?.type === 'success' && toast.message.startsWith(`Uploaded ${latest.name}.`);

  if (!ready) return (
    <LoadingScreen message={loadError || 'Connecting to your workspace…'}>
      <div className="pm-loading-actions">
        {loadError && <button className="pm-btn pm-btn-primary" onClick={() => {
          setLoadError('');
          setAttempt(n => n + 1);
        }}>Retry</button>}
        <button className="pm-btn pm-btn-ghost" onClick={onLogout}>Sign out</button>
      </div>
    </LoadingScreen>
  );

  return (
    <MotionConfig reducedMotion="user">
    <LibraryContext.Provider value={{rows, publish}}>
    <div id="stage">
    <motion.div id="win" initial={{ opacity:0, scale:.985 }} animate={{opacity:1, scale:1}} transition={{duration:.3,ease:out}}>
      <div id="titlebar" aria-hidden="true">
        <i className="dot bg-[#ff5f57]" /><i className="dot bg-[#febc2e]" /><i className="dot bg-[#28c840]" />
        <span className="title">ProjectMind AI</span>
      </div>
      <div id="body">

      <div className="hidden xl:contents">
      <Sidebar onManage={manage} user={user} onLogout={onLogout}
        projects={projects}
        activeProjectId={activeProjectId}
        activeChatId={activeChatId}

        isOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onSelectChat={handleSelectChat}
        onNewProjectClick={handleOpenCreateProject}

        onAddNewChat={handleAddNewChat}
      />

      </div>
      {/* Mobile Drawer Overlay when user opens mobile drawer menu */}
      {isSidebarMobileOpen && (
        <dialog ref={drawer} aria-label="Workspace menu" onCancel={() => setIsSidebarMobileOpen(false)}
          className="fixed inset-0 m-0 h-dvh w-screen max-w-none max-h-none bg-transparent backdrop:bg-black/60 backdrop:backdrop-blur-sm"
          onClick={() => setIsSidebarMobileOpen(false)}
        >
          <div
            className="w-fit h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar onManage={manage} user={user} onLogout={onLogout}
              projects={projects}
              activeProjectId={activeProjectId}
              activeChatId={activeChatId}

              isOpen={true}
              onToggleSidebar={() => setIsSidebarMobileOpen(false)}
              onSelectChat={handleSelectChat}
              onNewProjectClick={() => { setIsSidebarMobileOpen(false); handleOpenCreateProject(); }}

              onAddNewChat={(p) => { setIsSidebarMobileOpen(false); handleAddNewChat(p); }}
            />
          </div>
        </dialog>
      )}

      {/* 2. Primary Communication Content Area */}
      <main id="main" className={chatting ? 'pm-chat' : 'pm-home'}>
        <HeroBackground mode={appearance.mode} chat={chatting} thinking={thinking} generating={isTyping && streamChat === activeChatId} mood={reaction ?? 'idle'} />
        <AnimatePresence>{!chatting && <ModeRail {...appearance} />}</AnimatePresence>
        <TopBar
          activeProject={activeProject}
          activeChat={activeChat}
          onUploadPDFClick={handleUploadPDFFromUI}
          onNewChatClick={() => handleAddNewChat()}
          onToggleSidebarMobile={() => setIsSidebarMobileOpen(!isSidebarMobileOpen)}
        />

        {busy && <div role="status" className="pm-busy"><Mascot size={22} mood="thinking" />{busy}</div>}
        {/* 3. Messages List Display Area */}
        <div onScroll={event => {
          const panel = event.currentTarget;
          follow.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 72;
          setShowLatest(!follow.current);
        }} className="pm-scroll">
          <AnimatePresence>
          {activeChat && activeChat.messages.length > 0 ? (
            <motion.div key="chat" id="chatinner" initial={{opacity:0, y:16}} animate={{opacity:1,y:0}} transition={{delay:.1,duration:.3,ease:out}}>
              {activeChat.messages.map((message) => (
                <div key={message.id}>
                  <AnswerSources.Provider value={{sources:message.sources, open:setEvidence}}>
                    <ChatMessage message={message} streaming={isTyping && streamChat === activeChatId && message === activeChat.messages.at(-1)} />
                  </AnswerSources.Provider>
                  {!!message.sources?.length && <div className="cites" role="group" aria-label="Sources">
                    <span className="pm-source-label"><FileText size={14} /> Sources</span>{message.sources.map((source, i) => (
                    <CitationChip key={source.chunk_id} source={source} index={i}
                      onClick={() => setEvidence(source)} />
                  ))}</div>}
                  {message.status === 'interrupted' && message.role === 'assistant' && (
                    <button disabled={isTyping} className="text-sm text-amber-300" onClick={() => {
                      const prompt = activeChat.messages.find(m => m.turnId === message.turnId && m.role === 'user');
                      if (prompt) void handleSendMessage(prompt.content, message.turnId);
                    }}>Interrupted · Retry</button>
                  )}
                </div>
              ))}

              {thinking && <ThinkingIndicator />}
              {!isTyping && activeChat.messages.at(-1)?.role === 'assistant' && (
                <div className="sugg">
                  {['Summarize the key points', 'Explain in more detail'].map((prompt, i) => (
                    <motion.button key={prompt} className="sg" disabled={!!busy} onClick={() => handleSendMessage(prompt)}
                      initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.4,delay:i*.1,ease:out}}>{prompt}</motion.button>
                  ))}
                </div>
              )}
              <div ref={messagesEndRef} />
            </motion.div>
          ) : (
            <DashboardHome key="dashboard" name={firstName} project={activeProject} mode={appearance.mode}>
              {!activeProject ? <div className="mt-6">
                <h2 className="sr-only">Create your first project</h2>
                <button id="empty-state-create-project-btn" className="newchat" onClick={handleOpenCreateProject}>
                  <PlusCircle size={18} />Create project
                </button>
              </div> : !activeChat ? <button className="sg mt-5" onClick={() => handleAddNewChat()}>New Chat</button>
                : !(rows?.length ?? activeProject.documents.length) && <button className="sg mt-5" onClick={handleUploadPDFFromUI}>Upload a PDF</button>}
            </DashboardHome>
          )}
          </AnimatePresence>
        </div>
        <div className="pm-controls">
        {chatting && showLatest && <button className="pm-jump" aria-label="Jump to latest" title="Jump to latest"
          onClick={() => messagesEndRef.current?.scrollIntoView({ block: 'end' })}>
            <ArrowDown size={18} aria-hidden="true" />
          </button>}
        {isTyping && <div className="pm-gen-bar">
          {streamChat !== activeChatId ? <span>Generating in another chat</span> : !thinking && <WritingBadge />}
          <button className="pm-stop" onClick={() => abort.current?.abort()}><i aria-hidden="true" />Stop generation</button>
        </div>}
        {evidence && <dialog ref={viewer} aria-label="Supporting evidence"
          className={`pm-evidence ${citation ? 'is-pdf' : ''}`}
          onClose={() => { setCitation(''); setEvidence(null); setPdfState('idle'); }}>
          <header>
            <span className="pm-source-label"><BookOpen size={16} /> Supporting evidence</span>
            <button className="pm-icon-btn" aria-label="Close source" onClick={() => viewer.current?.close()}><X size={18} /></button>
          </header>
          <div className="pm-source-title">
            <span className="pm-pdf-icon"><FileText size={22} /></span>
            <div>
              <h2>{evidence.filename}</h2>
              <p>Source {[evidence.citation, ...(evidence.aliases ?? [])].join(', ')} · Page {evidence.page}</p>
            </div>
          </div>
          {citation ? <iframe title="Cited page" src={citation} /> :
            <blockquote tabIndex={0}>
              {evidence.excerpt || 'This passage is unavailable. Open the cited page to verify the answer.'}
            </blockquote>}
          <footer>
            {pdfState === 'failed' && <span role="alert">PDF unavailable. Please retry.</span>}
            <button className="pm-btn pm-btn-primary" disabled={pdfState === 'loading'} onClick={async event => {
              if (citation) return setCitation('');
              const button = event.currentTarget;
              setPdfState('loading');
              try {
                const url = await originalPDF(evidence.document_id);
                if (!button.isConnected) return URL.revokeObjectURL(url);
                setCitation(`${url}#page=${evidence.page}`);
                setPdfState('idle');
              } catch {
                if (button.isConnected) setPdfState('failed');
              }
            }}>
              {citation ? <><ArrowLeft size={16} /> Back to passage</> :
                <><BookOpen size={16} /> {pdfState === 'loading' ? 'Opening PDF…' : 'Open original PDF'}</>}
            </button>
          </footer>
        </dialog>}
        </div>
        {/* 5. Sticky Bottom Chat Input panel bar */}
        {activeChat && (
          <ChatInput
            projectName={activeProject?.name} followUp={chatting} {...appearance}
            onSendMessage={handleSendMessage}
            key={activeChat.id}
            onUpload={handleUploadPDFFromUI}
            disabled={isTyping || !!busy}
          />
        )}
        {uploaded && <SuccessSheet name={latest.name} item={rows?.find(item => item.id === latest.id)} close={() => setToast(null)} />}
      </main>
      </div>
    </motion.div>

      {/* Hidden file input for header PDF upload trigger */}
      <input
        type="file"
        ref={topBarFileInputRef}
        onChange={handleTopBarFileChange}
        className="hidden"
        accept=".pdf"
      />

      {/* Modern float notifications toast */}
      {toast && !uploaded && (
        <div className={`fixed top-4 right-4 max-w-[90vw] max-h-[70vh] overflow-auto z-55 flex items-center gap-2.5 px-4.5 py-3 rounded-lg border shadow-2xl animate-scale-up text-xs font-sans ${
          toast.type === 'success'
            ? 'bg-emerald-950/90 border-emerald-500/20 text-emerald-200'
            : toast.type === 'error'
            ? 'bg-rose-950/90 border-rose-500/20 text-rose-200'
            : 'bg-white/90 border-pm-border text-pm-text-primary'
        }`}>
          <div className={`size-1.5 rounded-full ${
            toast.type === 'success' ? 'bg-emerald-400' : toast.type === 'error' ? 'bg-rose-400' : 'bg-neutral-400 animate-pulse'
          }`} />
          <span role={toast.type === 'error' ? 'alert' : 'status'}>{toast.message}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast(null)} className="ml-1.5 text-pm-muted hover:text-white cursor-pointer font-bold">&times;</button>
        </div>
      )}

      {editing && (
        <dialog ref={dialog} aria-label={editing.chat ? 'Chat settings' : 'Project settings'} className="pm-modal"
          onCancel={event => { if (busy) event.preventDefault(); else setEditing(null); }}>
          <form onSubmit={saveChanges}>
            {!confirmDelete ? <>
              <header className="pm-modal-head">
                <span className="pm-modal-icon">{editing.chat ? <MessageSquare size={18} /> : <Folder size={18} />}</span>
                <div className="min-w-0">
                  <h2>{editing.chat ? 'Chat settings' : 'Project settings'}</h2>
                  <p className="truncate">{editing.chat ? `In ${editing.project.name}` : `${editing.project.chats.length} chat${editing.project.chats.length === 1 ? '' : 's'}`}</p>
                </div>
                <button type="button" className="pm-icon-btn ml-auto" aria-label="Close settings" disabled={!!busy} onClick={() => setEditing(null)}><X size={18} /></button>
              </header>
              {editError && <p role="alert" className="pm-modal-error">{editError}</p>}
              <fieldset disabled={!!busy} className="pm-modal-body">
                <label className="pm-field">{editing.chat ? 'Chat name' : 'Project name'}
                  <input name="name" required maxLength={120} autoFocus defaultValue={editing.chat?.title ?? editing.project.name} />
                </label>
                {!editing.chat && <label className="pm-field">Description <span>Optional</span>
                  <textarea name="description" rows={3} maxLength={2000} defaultValue={editing.project.description ?? ''}
                    placeholder="What is this project about?" />
                </label>}
                <section className="pm-danger">
                  <div>
                    <h3>Delete this {editing.chat ? 'chat' : 'project'}</h3>
                    <p>{editing.chat ? 'Removes the conversation and its messages.' : 'Removes every chat, message and uploaded PDF in it.'}</p>
                  </div>
                  <button type="button" className="pm-btn pm-btn-danger-outline" onClick={() => { setEditError(''); setConfirmDelete(true); }}>
                    <Trash2 size={15} />Delete
                  </button>
                </section>
              </fieldset>
              <footer className="pm-modal-foot">
                <button type="button" className="pm-btn pm-btn-ghost" disabled={!!busy} onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="pm-btn pm-btn-primary" disabled={!!busy}>{busy || 'Save changes'}</button>
              </footer>
            </> : <>
              <div className="pm-confirm">
                <span className="pm-confirm-icon"><Trash2 size={22} /></span>
                <h2>Delete {editing.chat ? 'chat' : 'project'}?</h2>
                <p className="break-words">
                  “{editing.chat?.title ?? editing.project.name}” and {editing.chat ? 'all its messages' : 'all its chats, messages and indexed documents'} will be permanently deleted. This cannot be undone.
                </p>
                {editError && <p role="alert" className="pm-modal-error">{editError}</p>}
              </div>
              <footer className="pm-modal-foot">
                <button type="button" className="pm-btn pm-btn-ghost" disabled={!!busy} onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="pm-btn pm-btn-danger" disabled={!!busy}>{busy || 'Confirm deletion'}</button>
              </footer>
            </>}
          </form>
        </dialog>
      )}

      {/* 6. Dynamic Create Project Modal Overlay */}
      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onCreate={handleCreateProject}
      />

    </div>
    </LibraryContext.Provider>
    </MotionConfig>
  );
}
