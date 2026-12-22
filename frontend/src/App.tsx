import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  MessageSquare, 
  UploadCloud, 
  FileText, 
  CornerDownRight, 
  Compass, 
  Database, 
  Code,
  Smartphone,
  CheckCircle,
  FolderOpen,
  ArrowRight,
  Info,
  PlusCircle,
  Image,
  PenTool,
  Globe
} from 'lucide-react';

import { Project, Chat, Message, UserProfile, DocFile } from './types';
import { INITIAL_PROJECTS, INITIAL_USER } from './data/mockData';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ChatMessage } from './components/ChatMessage';
import { ChatInput } from './components/ChatInput';
import { CreateProjectModal } from './components/CreateProjectModal';
import { SettingsModal } from './components/SettingsModal';

import { fetchProjects, createProject } from './api/projectApi';
import { fetchChats, createChat, fetchMessages, updateChatTitle } from './api/chatApi';
import { uploadProjectFile } from './api/uploadApi';
import { submitStreamChat } from './services/streamService';

export default function App() {
  // 1. Core States with local storage integration
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('valkyrie_projects');
    return saved ? JSON.parse(saved) : INITIAL_PROJECTS;
  });

  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const saved = localStorage.getItem('valkyrie_active_project_id');
    return saved ? saved : (INITIAL_PROJECTS.length > 0 ? INITIAL_PROJECTS[0].id : null);
  });

  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const saved = localStorage.getItem('valkyrie_active_chat_id');
    if (saved) return saved;
    if (INITIAL_PROJECTS.length > 0 && INITIAL_PROJECTS[0].chats.length > 0) {
      return INITIAL_PROJECTS[0].chats[0].id;
    }
    return null;
  });

  const [user, setUser] = useState<UserProfile>(() => {
    const saved = localStorage.getItem('valkyrie_user');
    return saved ? JSON.parse(saved) : INITIAL_USER;
  });

  // 2. UI View and Loading States
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSidebarMobileOpen, setIsSidebarMobileOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const topBarFileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // 3. Sync states to localStorage on change
  useEffect(() => {
    localStorage.setItem('valkyrie_projects', JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    if (activeProjectId) {
      localStorage.setItem('valkyrie_active_project_id', activeProjectId);
    }
  }, [activeProjectId]);

  useEffect(() => {
    if (activeChatId) {
      localStorage.setItem('valkyrie_active_chat_id', activeChatId);
    }
  }, [activeChatId]);

  useEffect(() => {
    localStorage.setItem('valkyrie_user', JSON.stringify(user));
  }, [user]);

  const mergeCachedProjects = (fetched: Project[], cached: Project[]): Project[] => {
    return fetched.map(fp => {
      const cachedProject = cached.find(cp => cp.id === fp.id);
      const mergedChats = (Array.isArray(fp.chats) && fp.chats.length > 0)
        ? fp.chats.map(chat => {
            const cachedChat = cachedProject?.chats?.find(cc => cc.id === chat.id);
            return {
              ...chat,
              messages: Array.isArray(chat.messages) && chat.messages.length > 0
                ? chat.messages
                : cachedChat?.messages || []
            };
          })
        : cachedProject?.chats || [];

      return {
        ...fp,
        documents: Array.isArray(fp.documents) && fp.documents.length > 0 ? fp.documents : (cachedProject?.documents || []),
        chats: mergedChats
      };
    });
  };

  // Load projects from backend on startup
  useEffect(() => {
    async function loadInitial() {
      setIsLoading(true);
      const cachedProjects = localStorage.getItem('valkyrie_projects');
      const parsedCachedProjects: Project[] = cachedProjects ? JSON.parse(cachedProjects) : [];

      try {
        const fetched = await fetchProjects();
        let mergedProjects = fetched.length > 0 ? mergeCachedProjects(fetched, parsedCachedProjects) : parsedCachedProjects;
        if (mergedProjects.length === 0) {
          throw new Error('No projects retrieved from backend or cache.');
        }

        setProjects(mergedProjects);

        let nextProjId = mergedProjects[0].id;
        const savedProjId = localStorage.getItem('valkyrie_active_project_id');
        if (savedProjId && mergedProjects.some(p => p.id === savedProjId)) {
          nextProjId = savedProjId;
        }
        setActiveProjectId(nextProjId);

        const activeProject = mergedProjects.find(p => p.id === nextProjId);
        const chatList = (activeProject?.chats && activeProject.chats.length > 0)
          ? activeProject.chats
          : await fetchChats(nextProjId);

        let nextChatId = chatList.length > 0 ? chatList[0].id : null;
        const savedChatId = localStorage.getItem('valkyrie_active_chat_id');
        if (savedChatId && chatList.some(c => c.id === savedChatId)) {
          nextChatId = savedChatId;
        }
        setActiveChatId(nextChatId);

        setProjects(prev => prev.map(p => {
          if (p.id === nextProjId) {
            return {
              ...p,
              chats: chatList
            };
          }
          return p;
        }));

        if (nextChatId) {
          const existingChat = chatList.find(c => c.id === nextChatId);
          const msgs = (existingChat?.messages && existingChat.messages.length > 0)
            ? existingChat.messages
            : await fetchMessages(nextChatId);

          setProjects(prev => prev.map(p => {
            if (p.id === nextProjId) {
              return {
                ...p,
                chats: p.chats.map(c => c.id === nextChatId ? { ...c, messages: msgs } : c)
              };
            }
            return p;
          }));
        }
      } catch (err) {
        console.warn("Could not retrieve initial project stack, running local persistent storage:", err);
        if (parsedCachedProjects.length > 0) {
          setProjects(parsedCachedProjects);
        }
        showToast("Running on cached storage. Backend is currently offline.", "info");
      } finally {
        setIsLoading(false);
      }
    }
    loadInitial();
  }, []);

  // Adjust active chat if active project changes to prevent mismatch
  const handleSelectChat = async (projectId: string, chatId: string) => {
    setActiveProjectId(projectId);
    setActiveChatId(chatId);
    setIsSidebarMobileOpen(false); // Close drawer on mobile click

    const cachedProjects = localStorage.getItem('valkyrie_projects');
    const parsedCachedProjects: Project[] = cachedProjects ? JSON.parse(cachedProjects) : [];
    const cachedProject = parsedCachedProjects.find(p => p.id === projectId);
    const cachedChat = cachedProject?.chats?.find(c => c.id === chatId);

    try {
      // Lazy fetch chats from backend to verify state
      const chatList = await fetchChats(projectId);
      setProjects(prev => prev.map(p => p.id === projectId ? { ...p, chats: chatList } : p));

      if (chatId) {
        const msgs = cachedChat?.messages?.length > 0 ? cachedChat.messages : await fetchMessages(chatId);
        setProjects(prev => prev.map(p => p.id === projectId ? {
          ...p,
          chats: p.chats.map(c => c.id === chatId ? { ...c, messages: msgs } : c)
        } : p));
      }
    } catch (err) {
      console.warn("Caching thread message fetch during select action:", err);
      if (cachedProject) {
        setProjects(prev => prev.map(p => p.id === projectId ? cachedProject : p));
      }
    }
  };

  const activeProject = projects.find(p => p.id === activeProjectId) || null;
  const activeChat = activeProject?.chats.find(c => c.id === activeChatId) || null;

  // 4. Scroll alignment callback
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [activeChat?.messages?.length, isTyping]);

  // 5. Action: Open Project Creator Doc Drag Dialog
  const handleOpenCreateProject = () => {
    setIsCreateProjectOpen(true);
  };

  const handleCreateProject = async (name: string, description: string, rawFiles: File[]) => {
    setIsLoading(true);
    try {
      showToast(`Provisioning workspace project: "${name}"...`, "info");
      const newProj = await createProject(name, description);
      
      const uploadedDocs: DocFile[] = [];
      if (rawFiles && rawFiles.length > 0) {
        showToast(`Processing raw assets upload (${rawFiles.length} file)...`, "info");
        for (const f of rawFiles) {
          try {
            const uploadedDoc = await uploadProjectFile(newProj.id, f);
            uploadedDocs.push(uploadedDoc);
          } catch (uploadError) {
            console.error(`File upload error on ${f.name}:`, uploadError);
            showToast(`Fail to import referenced doc: "${f.name}"`, "error");
          }
        }
      }

      // Automatically register primary Workspace Chat block
      const initChat = await createChat(newProj.id, 'Welcome Workspace Chat');

      const completedProject: Project = {
        ...newProj,
        documents: uploadedDocs,
        chats: [initChat]
      };

      setProjects(prev => [...prev, completedProject]);
      setActiveProjectId(completedProject.id);
      setActiveChatId(initChat.id);
      showToast(`Project "${name}" and attachments indexed!`, "success");
    } catch (err) {
      console.error("Project setup failed. Initializing offline backup:", err);
      showToast("Backend error. Initiating offline mode project layout.", "error");

      // Local backup model logic:
      const fallbackId = crypto.randomUUID();
      const fallbackDocs: DocFile[] = rawFiles.map((f, idx) => ({
        id: crypto.randomUUID(),
        name: f.name,
        size: f.size > 1024 * 1024 ? `${(f.size / (1024 * 1024)).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB`,
        type: f.type || 'application/pdf',
        uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      }));
      const fallbackChat: Chat = {
        id: `chat_${Date.now()}_fallback`,
        title: 'Welcome Workspace Chat',
        createdAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        messages: [
          {
            id: `msg_fallback_${Date.now()}`,
            role: 'assistant',
            content: `Welcome to **${name}**! *(Offline Cache Mode active, backend connection offline)* \n\n${description ? `> *${description}*` : ''}\n\nI have successfully cached your PDF assets locally in the browser memory. You can continue typing prompt queries!`,
            timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
          }
        ]
      };
      
      const fallbackProj: Project = {
        id: fallbackId,
        name,
        description,
        createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        documents: fallbackDocs,
        chats: [fallbackChat]
      };

      setProjects(prev => [...prev, fallbackProj]);
      setActiveProjectId(fallbackId);
      setActiveChatId(fallbackChat.id);
    } finally {
      setIsLoading(false);
    }
  };

  // 6. Action: Add New Chat within Active Project
  const handleAddNewChat = async (projectId: string = activeProjectId || '') => {
    if (!projectId) {
      setIsCreateProjectOpen(true);
      return;
    }

    const parentProj = projects.find(p => p.id === projectId);
    if (!parentProj) return;

    setIsLoading(true);
    try {
      const idx = parentProj.chats.length + 1;
      const nextTitle = `Chat History ${idx}`;
      const newChat = await createChat(projectId, nextTitle);

      setProjects(prev => prev.map(p => {
        if (p.id === projectId) {
          return {
            ...p,
            chats: [newChat, ...p.chats]
          };
        }
        return p;
      }));

      setActiveProjectId(projectId);
      setActiveChatId(newChat.id);
      showToast(`Added new Chat context: "${nextTitle}"`, "success");
    } catch (err) {
      console.warn("Creating local cached chat thread:", err);
      showToast("Live server down. Initialized local chat thread.", "info");

      const fallbackId = crypto.randomUUID();
      const fallbackTitle = `Chat History ${parentProj.chats.length + 1}`;
      const fallbackChat: Chat = {
        id: fallbackId,
        title: fallbackTitle,
        createdAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        messages: []
      };

      setProjects(prev => prev.map(p => {
        if (p.id === projectId) {
          return {
            ...p,
            chats: [fallbackChat, ...p.chats]
          };
        }
        return p;
      }));

      setActiveProjectId(projectId);
      setActiveChatId(fallbackId);
    } finally {
      setIsLoading(false);
    }
  };

  // 7. Action: PDF upload via top bar triggers native file selector
  const handleUploadPDFFromUI = () => {
    if (!activeProject) {
      showToast("Select a project first before attaching docs.", "info");
      return;
    }
    topBarFileInputRef.current?.click();
  };

  const handleTopBarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeProject) return;
    const f = e.target.files?.[0];
    if (!f) return;

    setIsUploading(true);
    showToast(`Uploading index file: ${f.name}...`, "info");
    try {
      const doc = await uploadProjectFile(activeProject.id, f);
      
      setProjects(prev => prev.map(p => {
        if (p.id === activeProject.id) {
          return {
            ...p,
            documents: [doc, ...p.documents]
          };
        }
        return p;
      }));
      showToast(`Document uploaded and parsed successfully: ${f.name}`, "success");
    } catch (err) {
      console.error("Document upload failed:", err);
      showToast("Online upload failed. Registering document mock representation offline.", "info");

      const mockDoc: DocFile = {
        id: `doc_${Date.now()}`,
        name: f.name,
        size: f.size > 1024 * 1024 ? `${(f.size / (1024 * 1024)).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB`,
        type: f.type || 'application/pdf',
        uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      };

      setProjects(prev => prev.map(p => {
        if (p.id === activeProject.id) {
          return {
            ...p,
            documents: [mockDoc, ...p.documents]
          };
        }
        return p;
      }));
    } finally {
      setIsUploading(false);
      if (topBarFileInputRef.current) {
        topBarFileInputRef.current.value = '';
      }
    }
  };

  // 8. Dynamic offline replies based on tags (used when streaming server is unreachable)
  const getSimulatedAIResponse = (prompt: string, attachedCount: number): string => {
    const raw = prompt.toLowerCase();
    
    if (raw.includes('oauth') || raw.includes('callback') || raw.includes('scope')) {
      return [
        "### Advanced OAuth Consent Setup & Verification Guidelines",
        "",
        "I noticed you're exploring OAuth scopes. When handling credentials in Google Cloud Console, always map scopes dynamically to reduce user warnings.",
        "",
        "#### Token validation endpoint:",
        "To inspect active authorization token claims dynamically without triggering full roundtrips, check Google token info:",
        "```bash",
        "curl https://oauth2.googleapis.com/tokeninfo?access_token=YOUR_ACCESS_TOKEN",
        "```",
        "",
        "#### Suggested Scopes Hierarchy:",
        "| Workspace Scope URL | Category | Risk Profile |",
        "| :--- | :--- | :--- |",
        "| `.../auth/calendar.readonly` | Calendar | Read-Only (Low) |",
        "| `.../auth/sheets` | Sheets | Full Write (High) |",
        "| `.../auth/gmail.modify` | Gmail Inbox | Read/Write (Restricted) |",
        "",
        "*Consent Banner Tip:* Keep your testing users limited to under 100 before submitting your branding screen for verified production audits!"
      ].join('\n');
    }

    if (raw.includes('cls') || raw.includes('shift') || raw.includes('transition')) {
      return [
        "### Resolving Cumulative Layout Shift in Next.js Transition Portals",
        "",
        "To mitigate layouts shifting unexpectedly when page router switches, enforce fixed dimension components or layout placeholders.",
        "",
        "#### Recommended Transition Wrapper:",
        "```typescript",
        "import { motion, AnimatePresence } from 'motion/react';",
        "",
        "export default function SmoothPageWrapper({ children }) {",
        "  return (",
        "    <AnimatePresence mode=\"wait\">",
        "      <motion.div",
        "        initial={{ opacity: 0, y: 8 }}",
        "        animate={{ opacity: 1, y: 0 }}",
        "        exit={{ opacity: 0, y: -8 }}",
        "        transition={{ duration: 0.22, ease: 'easeInOut' }}",
        "        className=\"min-h-screen w-full bg-slate-950 text-slate-100\"",
        "      >",
        "        {children}",
        "      </motion.div>",
        "    </AnimatePresence>",
        "  );",
        "}",
        "```",
        "",
        "#### Best CSS Practices:",
        "- Enforce `content-visibility: auto` on extremely long text rows.",
        "- Set strict aspect-ratios (`aspect-video` / `aspect-[4/3]`) on skeleton loads to save exact pixels layout boundaries before hydration kicks in."
      ].join('\n');
    }

    if (raw.includes('tailwind') || raw.includes('v4') || raw.includes('theme')) {
      return [
        "### Tailwind v4 Styling Cheat Sheet",
        "",
        "Here are premium custom `@utility` and background-shading patterns using Tailwind v4 styles:",
        "",
        "```css",
        "@import \"tailwindcss\";",
        "",
        "@theme {",
        "  --color-cyber-dark: #060913;",
        "  --color-neon-slate: #1e293b;",
        "}",
        "",
        "@utility inline-glow {",
        "  box-shadow: 0 0 12px var(--color-indigo-500);",
        "  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);",
        "}",
        "```",
        "",
        "Using these utilities:",
        "```html",
        "<div class=\"bg-cyber-dark text-slate-150 p-6 inline-glow\">",
        "  Flexible Tailwind v4 Custom Shorter Tokens!",
        "</div>",
        "```"
      ].join('\n');
    }

    return [
      "### Interactive Workspace Reply received!",
      "",
      `You typed: > *"${prompt}"*`,
      attachedCount > 0 ? `\n*Reference upload payload metadata detected: parsed and validated ${attachedCount} document sources successfully.*` : "",
      "",
      "This is a beautiful, 100% functional modern frontend-only dashboard built using modular components and Tailwind v4 CSS.",
      "",
      "#### Here is what you can interact with:",
      "1. **Dynamic Workspace Projects**: Click **\"New Project\"** in the sidebar to declare custom folders, drag and drop documents, and see initial welcome messages compile instantly.",
      "2. **Multiple Parallel Chats**: Inside any project, hit **\"New Chat\"** on the top bar. You'll enter a dedicated empty-state context.",
      "3. **Reference PDF Simulation**: Hit **\"Upload PDF\"** on the workspace bar. You'll see random high-fidelity docs instantly populate. Click the document tag in the top bar to analyze your file directory tree!",
      "4. **LLM Temperature Adjustments**: Tap the **Yasvanth (Pro Workspace)** card in the bottom left, modify temperature thresholds, change system blueprints, and save values to look at active LocalStorage state persistence.",
      "",
      "Feel free to write advanced questions or click recommendation chips on empty chat screens!"
    ].join('\n');
  };

  // 9. Action: Sending Message
  const handleSendMessage = async (text: string, attachedDocs: DocFile[]) => {
    if (!activeProjectId || !activeChatId) return;

    const activeChat = projects
      .find(p => p.id === activeProjectId)
      ?.chats.find(c => c.id === activeChatId);

    const normalizedText = text.trim();
    const isPlaceholder = activeChat?.title?.startsWith('Chat History ') || activeChat?.title === 'Welcome Workspace Chat';
    const newTitle = isPlaceholder && normalizedText
      ? (normalizedText.length > 24 ? normalizedText.substring(0, 24).trim() + '...' : normalizedText)
      : activeChat?.title || 'New Chat';

    const userMessage: Message = {
      id: `msg_user_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      attachments: attachedDocs
    };

    // 1. Add user message to state optimistically and update title locally
    setProjects(prev => {
      return prev.map(p => {
        if (p.id === activeProjectId) {
          return {
            ...p,
            chats: p.chats.map(c => {
              if (c.id === activeChatId) {
                return {
                  ...c,
                  title: newTitle,
                  messages: [...c.messages, userMessage]
                };
              }
              return c;
            })
          };
        }
        return p;
      });
    });

    if (isPlaceholder && activeChat) {
      updateChatTitle(activeChatId, newTitle).catch(err => {
        console.warn('Unable to persist chat title:', err);
      });
    }

    // 2. Add temporary blank assistant message for progressive stream typing
    const assistantMsgId = `msg_async_assistant_${Date.now()}`;
    const initialAssistantMsg: Message = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    };

    setProjects(prev => {
      return prev.map(p => {
        if (p.id === activeProjectId) {
          return {
            ...p,
            chats: p.chats.map(c => {
              if (c.id === activeChatId) {
                return {
                  ...c,
                  messages: [...c.messages, initialAssistantMsg]
                };
              }
              return c;
            })
          };
        }
        return p;
      });
    });

    setIsTyping(true);

    try {
      await submitStreamChat({
        question: text,
        projectId: activeProjectId,
        chatId: activeChatId,
        onChunk: (chunk: string) => {
          // Append the text chunk progressively
          setProjects(prev => {
            return prev.map(p => {
              if (p.id === activeProjectId) {
                return {
                  ...p,
                  chats: p.chats.map(c => {
                    if (c.id === activeChatId) {
                      return {
                        ...c,
                        messages: c.messages.map(m => {
                          if (m.id === assistantMsgId) {
                            return {
                              ...m,
                              content: m.content + chunk
                            };
                          }
                          return m;
                        })
                      };
                    }
                    return c;
                  })
                };
              }
              return p;
            });
          });
        },
        onComplete: (fullText: string) => {
          setIsTyping(false);
          scrollToBottom();
        },
        onError: (streamError) => {
          console.warn("Live streaming connection failed. Rendering fallbacks:", streamError);
          const offlineContent = getSimulatedAIResponse(text, attachedDocs.length);
          
          setProjects(prev => {
            return prev.map(p => {
              if (p.id === activeProjectId) {
                return {
                  ...p,
                  chats: p.chats.map(c => {
                    if (c.id === activeChatId) {
                      return {
                        ...c,
                        messages: c.messages.map(m => {
                          if (m.id === assistantMsgId) {
                            return {
                              ...m,
                              content: `*(Streaming Server offline – local workspace response served)*\n\n${offlineContent}`
                            };
                          }
                          return m;
                        })
                      };
                    }
                    return c;
                  })
                };
              }
              return p;
            });
          });
          setIsTyping(false);
        }
      });
    } catch (err) {
      console.error("General submission stream crash:", err);
      setIsTyping(false);
    }
  };

  // Click handler for prompt suggestion chips on empty states
  const handleSuggestionClick = (prompt: string) => {
    handleSendMessage(prompt, []);
  };

  return (
    <div className="flex h-screen w-screen bg-sleek-bg text-sleek-text-secondary select-none overflow-hidden font-sans">
      
      {/* 1. Collapsible Sidebar Panel Container */}
      <Sidebar 
        projects={projects}
        activeProjectId={activeProjectId}
        activeChatId={activeChatId}
        user={user}
        isOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onSelectChat={handleSelectChat}
        onNewProjectClick={handleOpenCreateProject}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onAddNewChat={handleAddNewChat}
      />

      {/* Mobile Drawer Overlay when user opens mobile drawer menu */}
      {isSidebarMobileOpen && (
        <div 
          className="fixed inset-0 z-30 bg-black/60 md:hidden backdrop-blur-sm animate-fade-in"
          onClick={() => setIsSidebarMobileOpen(false)}
        >
          <div 
            className="w-[260px] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar 
              projects={projects}
              activeProjectId={activeProjectId}
              activeChatId={activeChatId}
              user={user}
              isOpen={true}
              onToggleSidebar={() => setIsSidebarMobileOpen(false)}
              onSelectChat={handleSelectChat}
              onNewProjectClick={() => { setIsSidebarMobileOpen(false); handleOpenCreateProject(); }}
              onOpenSettings={() => { setIsSidebarMobileOpen(false); setIsSettingsOpen(true); }}
              onAddNewChat={(p) => { setIsSidebarMobileOpen(false); handleAddNewChat(p); }}
            />
          </div>
        </div>
      )}

      {/* 2. Primary Communication Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-sleek-bg relative">
        <TopBar 
          activeProject={activeProject}
          activeChat={activeChat}
          onUploadPDFClick={handleUploadPDFFromUI}
          onNewChatClick={() => handleAddNewChat()}
          onToggleSidebarMobile={() => setIsSidebarMobileOpen(!isSidebarMobileOpen)}
        />

        {/* 3. Messages List Display Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin flex flex-col bg-sleek-bg/50">
          {activeChat && activeChat.messages.length > 0 ? (
            <div className="flex-1 md:w-[60%] mx-auto w-[92%] py-4 divide-y divide-sleek-border/40">
              {activeChat.messages.map((message) => (
                <ChatMessage 
                  key={message.id} 
                  message={message} 
                  user={user} 
                />
              ))}

              {/* Dynamic simulated typing indicator placeholder */}
              {isTyping && (
                <div className="flex gap-4 p-4 sm:p-5 justify-start animate-fade-in">
                  <div className="size-8 sm:size-9 rounded-lg bg-sleek-accent-muted border border-sleek-accent/15 flex items-center justify-center text-sleek-accent select-none animate-pulse">
                    <Sparkles className="size-4.5 text-sleek-accent animate-spin" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1.5 text-xs text-sleek-text-secondary font-sans select-none">
                      <span className="font-semibold text-sleek-text-primary">Aura Assistant</span>
                      <span>•</span>
                      <span className="italic text-[10px]">generating spec tokens...</span>
                    </div>
                    {/* Animated pulse dots */}
                    <div className="flex items-center gap-1.5 bg-sleek-input border border-sleek-border px-4 py-3.5 rounded-2xl rounded-tl-none w-20 justify-center">
                      <div className="size-1.5 rounded-full bg-sleek-accent animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="size-1.5 rounded-full bg-sleek-accent/70 animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="size-1.5 rounded-full bg-sleek-accent/40 animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          ) : (
            /* 4. Beautiful Dashboard Empty State of ChatGPT/Claude design rules */
            <div className="flex-1 md:w-[60%] mx-auto w-[92%] px-4 flex flex-col justify-center items-center text-center py-6 select-none animate-fade-in bg-sleek-bg/40">
              <h2 className="text-3xl sm:text-[38px] font-sans font-semibold text-white tracking-tight mb-8">
                What's on your mind today?
              </h2>

              {activeProject ? (
                <div className="flex flex-wrap items-center justify-center gap-3 w-full max-w-2xl animate-fade-in">
                  <button
                    onClick={() => handleSuggestionClick("Create an image describing a modern responsive dashboard structure")}
                    className="flex items-center gap-2.5 px-4.5 py-2.5 border border-neutral-800 bg-transparent hover:bg-neutral-800/50 text-[#ececec] rounded-full text-[13px] font-sans font-medium transition duration-150 cursor-pointer shadow-sm active:scale-95"
                  >
                    <Image className="size-4 text-orange-400" />
                    <span>Create an image</span>
                  </button>

                  <button
                    onClick={() => handleSuggestionClick("Write or edit custom style variables inside index.css")}
                    className="flex items-center gap-2.5 px-4.5 py-2.5 border border-neutral-800 bg-transparent hover:bg-neutral-800/50 text-[#ececec] rounded-full text-[13px] font-sans font-medium transition duration-150 cursor-pointer shadow-sm active:scale-95"
                  >
                    <PenTool className="size-4 text-blue-400" />
                    <span>Write or edit</span>
                  </button>

                  <button
                    onClick={() => handleSuggestionClick("Look up standard Tailwind CSS fluid spacing rules")}
                    className="flex items-center gap-2.5 px-4.5 py-2.5 border border-neutral-800 bg-transparent hover:bg-neutral-800/50 text-[#ececec] rounded-full text-[13px] font-sans font-medium transition duration-150 cursor-pointer shadow-sm active:scale-95"
                  >
                    <Globe className="size-4 text-emerald-400" />
                    <span>Look something up</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <p className="text-sm text-neutral-400 max-w-md leading-relaxed mb-2">
                    Declare your workspace project folders to index manuals, generate source modules, and test sandbox callbacks instantly.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenCreateProject}
                    id="empty-state-create-project-btn"
                    className="flex items-center gap-2 px-5 py-2.5 bg-[#2f2f2f] hover:bg-[#3d3d3d] hover:scale-103 text-[#ececec] rounded-full text-xs font-bold shadow-xl transition-all cursor-pointer"
                  >
                    <PlusCircle className="size-4 text-white/85" />
                    <span>Build First Project Now</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5. Sticky Bottom Chat Input panel bar */}
        {activeProject && (
          <ChatInput 
            onSendMessage={handleSendMessage} 
            projectFiles={activeProject.documents} 
            disabled={isTyping || isUploading}
          />
        )}
      </div>

      {/* Hidden file input for header PDF upload trigger */}
      <input 
        type="file"
        ref={topBarFileInputRef}
        onChange={handleTopBarFileChange}
        className="hidden"
        accept=".pdf,.json,.txt,.md,.css,.js"
      />

      {/* Modern float notifications toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-55 flex items-center gap-2.5 px-4.5 py-3 rounded-lg border shadow-2xl animate-scale-up text-xs font-sans ${
          toast.type === 'success' 
            ? 'bg-emerald-950/90 border-emerald-500/20 text-emerald-200' 
            : toast.type === 'error'
            ? 'bg-rose-950/90 border-rose-500/20 text-rose-200'
            : 'bg-neutral-900/90 border-neutral-700 text-neutral-200'
        }`}>
          <div className={`size-1.5 rounded-full ${
            toast.type === 'success' ? 'bg-emerald-400' : toast.type === 'error' ? 'bg-rose-400' : 'bg-neutral-400 animate-pulse'
          }`} />
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-1.5 text-neutral-400 hover:text-white cursor-pointer font-bold">&times;</button>
        </div>
      )}

      {/* 6. Dynamic Create Project Modal Overlay */}
      <CreateProjectModal 
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onCreate={handleCreateProject}
      />

      {/* 7. Dynamic Workspace Settings Dialog Overlay */}
      <SettingsModal 
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        onSaveUser={setUser}
      />
    </div>
  );
}
