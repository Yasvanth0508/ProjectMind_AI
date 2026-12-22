import React, { useState } from 'react';
import { 
  Plus, 
  ChevronDown, 
  ChevronRight, 
  MessageSquare, 
  Folder, 
  Settings, 
  User, 
  ChevronLeft, 
  Menu,
  Sparkles,
  HelpCircle,
  LogOut,
  Files,
  ExternalLink
} from 'lucide-react';
import { Project, Chat, UserProfile } from '../types';

interface SidebarProps {
  projects: Project[];
  activeProjectId: string | null;
  activeChatId: string | null;
  user: UserProfile;
  isOpen: boolean;
  onToggleSidebar: () => void;
  onSelectChat: (projectId: string, chatId: string) => void;
  onNewProjectClick: () => void;
  onOpenSettings: () => void;
  onAddNewChat: (projectId: string) => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  activeChatId,
  user,
  isOpen,
  onToggleSidebar,
  onSelectChat,
  onNewProjectClick,
  onOpenSettings,
  onAddNewChat
}: SidebarProps) {
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>(() => {
    // Expand first project by default
    return projects.length > 0 ? { [projects[0].id]: true } : {};
  });
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const toggleProjectExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedProjects(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  if (!isOpen) {
    return (
      <div className="fixed md:relative z-40 h-screen w-0 md:w-16 bg-sleek-sidebar border-r border-sleek-border flex flex-col items-center py-4 transition-all duration-300">
        <button
          onClick={onToggleSidebar}
          id="expand-sidebar-btn"
          className="p-2 text-sleek-text-secondary hover:text-sleek-text-primary bg-sleek-input border border-sleek-border rounded-lg absolute -right-4 top-4 z-50 shadow-md cursor-pointer hover:scale-105 transition-all"
          title="Expand Sidebar"
        >
          <Menu className="size-4" />
        </button>
        
        {/* Minimal symbols when collapsed */}
        <div className="hidden md:flex flex-col items-center gap-6 mt-12 w-full h-full justify-between pb-4">
          <div className="flex flex-col gap-4 items-center w-full">
            <button
              onClick={onNewProjectClick}
              className="p-2 text-[#ececec] hover:text-white hover:bg-[#3d3d3d] rounded-xl transition-all cursor-pointer bg-[#2f2f2f]"
              title="New Project"
            >
              <Plus className="size-5" />
            </button>
            <div className="h-px bg-sleek-border w-10 my-1" />
            {projects.map(proj => {
              const isActive = proj.id === activeProjectId;
              return (
                <button
                  key={proj.id}
                  onClick={() => {
                    if (proj.chats.length > 0) {
                      onSelectChat(proj.id, proj.chats[0].id);
                    } else {
                      onAddNewChat(proj.id);
                    }
                  }}
                  className={`p-2 rounded-xl transition-all relative group cursor-pointer ${
                    isActive ? 'bg-sleek-accent-muted text-sleek-accent border border-sleek-accent/25' : 'text-sleek-text-secondary hover:bg-sleek-border hover:text-sleek-text-primary'
                  }`}
                >
                  <Folder className="size-5" />
                  {/* Tooltip */}
                  <span className="absolute left-14 top-1.5 hidden group-hover:block bg-sleek-modal border border-sleek-border text-sleek-text-primary px-2.5 py-1 text-xs rounded-md shadow-xl font-medium whitespace-nowrap z-50">
                    {proj.name}
                  </span>
                </button>
              );
            })}
          </div>
          
          <div className="flex flex-col gap-3 items-center w-full">
            <button
              onClick={onOpenSettings}
              className="p-2 text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border rounded-xl transition-all cursor-pointer"
              title="Settings"
            >
              <Settings className="size-5" />
            </button>
            <img
              src={user.avatarUrl}
              alt={user.name}
              onClick={onOpenSettings}
              className="size-8 rounded-full border border-sleek-border hover:border-sleek-accent transition-all cursor-pointer active:scale-95 duration-100"
              title={user.name}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed md:relative z-40 h-screen w-[260px] bg-sleek-sidebar border-r border-sleek-border flex flex-col text-sleek-text-secondary select-none transition-all duration-300">
      {/* Collapse controls */}
      <button
        onClick={onToggleSidebar}
        id="collapse-sidebar-btn"
        className="p-1.5 text-sleek-text-secondary hover:text-sleek-text-primary bg-sleek-input hover:bg-sleek-border border border-sleek-border rounded-lg absolute -right-3.5 top-5 z-50 shadow-md cursor-pointer hover:scale-105 transition-transform"
        title="Collapse Sidebar"
      >
        <ChevronLeft className="size-3.5" />
      </button>

      {/* Top Section: App Title & New Project */}
      <div className="p-4 flex flex-col gap-3 flex-shrink-0">
        <div className="flex items-center gap-2.5 px-1 py-1">
          <div className="bg-sleek-accent-muted border border-sleek-accent/25 p-2 rounded-lg text-sleek-accent shadow-sm shadow-black/40">
            <Sparkles className="size-[17px] animate-pulse" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sleek-text-primary text-sm tracking-wide">Aura AI Workspace</span>
            <span className="text-[10px] text-sleek-accent font-mono tracking-wider font-semibold uppercase">{user.tier}</span>
          </div>
        </div>

        <button
          onClick={onNewProjectClick}
          id="new-project-sidebar-btn"
          className="flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-bold text-[#ececec] bg-[#2f2f2f] hover:bg-[#3d3d3d] rounded-lg transition-all duration-150 cursor-pointer shadow-md shadow-black/50"
        >
          <Plus className="size-4" />
          <span>New Project</span>
        </button>
      </div>

      <hr className="border-t border-sleek-border px-4" />

      {/* Middle Section: Scrollable List of Projects */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1 scrollbar-thin">
        <div className="flex items-center justify-between px-2.5 pb-2 text-[10px] font-semibold tracking-wider text-sleek-text-secondary uppercase">
          <span>Active Workspaces</span>
          <span className="bg-sleek-input text-sleek-text-secondary px-1.5 py-0.5 rounded-full text-[9px] font-mono">{projects.length}</span>
        </div>
        
        {projects.map(proj => {
          const isProjectActive = proj.id === activeProjectId;
          const isExpanded = !!expandedProjects[proj.id];
          
          return (
            <div key={proj.id} className="space-y-0.5">
              {/* Project Entry Node */}
              <div
                onClick={() => {
                  // select first chat or create a mock chat immediately
                  if (proj.chats.length > 0) {
                    onSelectChat(proj.id, proj.chats[0].id);
                  } else {
                    onAddNewChat(proj.id);
                  }
                }}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer group transition-all duration-150 ${
                  isProjectActive 
                    ? 'bg-sleek-border text-sleek-text-primary font-medium' 
                    : 'text-sleek-text-secondary hover:bg-sleek-input hover:text-sleek-text-primary'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Folder className={`size-4 flex-shrink-0 ${isProjectActive ? 'text-sleek-accent' : 'text-sleek-text-secondary group-hover:text-sleek-text-primary'}`} />
                  <span className="truncate">{proj.name}</span>
                </div>
                
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddNewChat(proj.id);
                    }}
                    title="Add new chat inside project"
                    className="p-1 rounded text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border"
                  >
                    <Plus className="size-3" />
                  </button>
                  <button
                    onClick={(e) => toggleProjectExpand(proj.id, e)}
                    className="p-1 rounded text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border"
                  >
                    {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                  </button>
                </div>
              </div>

              {/* Chat histories list nested beneath */}
              {isExpanded && (
                <div className="pl-4 pr-1 py-0.5 space-y-0.5 border-l border-sleek-border ml-4 animate-fade-in">
                  {proj.chats.map(chat => {
                    const isChatActive = chat.id === activeChatId;
                    return (
                      <div
                        key={chat.id}
                        onClick={() => onSelectChat(proj.id, chat.id)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-[11.5px] cursor-pointer transition-all ${
                          isChatActive 
                            ? 'bg-sleek-accent-muted text-sleek-accent font-medium border border-sleek-accent/15' 
                            : 'text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-input'
                        }`}
                      >
                        <MessageSquare className={`size-3.5 flex-shrink-0 ${isChatActive ? 'text-sleek-accent' : 'text-sleek-text-secondary'}`} />
                        <span className="truncate flex-1 text-left">{chat.title}</span>
                      </div>
                    );
                  })}
                  
                  {proj.chats.length === 0 && (
                    <div 
                      onClick={() => onAddNewChat(proj.id)}
                      className="flex items-center gap-1 px-3 py-1.5 text-[11px] text-sleek-text-secondary hover:text-sleek-text-primary cursor-pointer italic"
                    >
                      <Plus className="size-3" />
                      <span>Start new talk...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <hr className="border-t border-sleek-border px-4" />

      {/* Bottom Section: Profile Settings block */}
      <div className="p-4 flex-shrink-0 relative select-none">
        {showProfileMenu && (
          <div className="absolute bottom-16 left-4 right-4 z-50 bg-sleek-modal border border-sleek-border rounded-xl py-1.5 shadow-2xl animate-scale-up">
            <button
              onClick={() => { setShowProfileMenu(false); onOpenSettings(); }}
              className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border transition-colors text-left"
            >
              <User className="size-4" />
              <span>Workspace Profile</span>
            </button>
            <button
              onClick={() => { setShowProfileMenu(false); onOpenSettings(); }}
              className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border transition-colors text-left"
            >
              <Settings className="size-4" />
              <span>Global Settings</span>
            </button>
            <hr className="border-t border-sleek-border my-1" />
            <a
              href="https://ai.studio/build"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between w-full px-3.5 py-2 text-xs text-sleek-text-secondary hover:text-sleek-text-primary hover:bg-sleek-border transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <HelpCircle className="size-4" />
                <span>AI Builder Studio</span>
              </span>
              <ExternalLink className="size-3 text-sleek-text-secondary" />
            </a>
            <hr className="border-t border-sleek-border my-1" />
            <button
              onClick={() => { setShowProfileMenu(false); alert("Logged out successfully! (Frontend Simulation)"); }}
              className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs text-rose-450 hover:text-rose-350 hover:bg-rose-955/15 transition-colors text-left"
            >
              <LogOut className="size-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        <div 
          onClick={() => setShowProfileMenu(!showProfileMenu)}
          className="flex items-center justify-between p-2 rounded-xl bg-sleek-input border border-sleek-border hover:bg-sleek-border/40 hover:border-sleek-border transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img 
              src={user.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&h=256&auto=format&fit=crop'} 
              alt={user.name} 
              referrerPolicy="no-referrer"
              className="size-8 rounded-full object-cover border border-sleek-border flex-shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-sleek-text-primary truncate">{user.name}</span>
              <span className="text-[10px] text-sleek-text-secondary truncate">{user.email}</span>
            </div>
          </div>
          <ChevronDown className="size-3.5 text-sleek-text-secondary hover:text-sleek-text-primary" />
        </div>
      </div>
    </div>
  );
}
